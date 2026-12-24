// What the Mac's web view runs to play a recording (scripts/build-door-pack.mjs): the web's own player, so every part it
// can play, its speeds, Skip Silence and Voice Boost are the web's. The app gives it each part's bytes as they are asked
// for, and hears where it is.
import '../../shared/audio-timeline.ts';
import '../../shared/audio-peaks.ts';
import '../../shared/audio-squeeze.ts';
import '../../shared/audio-output.ts';
import { AudioPlayer } from '../../shared/audio-player.ts';

const app = message => globalThis.webkit.messageHandlers.sound.postMessage(message);
let player = null;
let silences = {};

async function fileOf({ id, mime }) {
  const data = await app({ asks: id });
  if (!data) throw new Error('load');
  const bytes = Uint8Array.from(atob(data), letter => letter.charCodeAt(0));
  return new Blob([bytes], { type: mime });
}

function open(sound) {
  close();
  ({ silences } = sound);
  const mine = AudioPlayer.create({ segments: sound.segments, urlOf: fileOf });
  player = mine;
  const tell = what => player === mine && app({ at: mine.time(), isPlaying: mine.playing(), ...what });
  mine.on('time', () => tell({}));
  mine.on('end', () => tell({ hasEnded: true }));
  mine.on('error', failed => tell({ failed: failed instanceof Error ? failed.message : '' }));
}

function close() {
  player?.destroy();
  player = null;
}

globalThis.sound = {
  open,
  close,
  play: () => void player?.play(),
  pause: () => player?.pause(),
  seek: at => {
    if (!player) return;
    // A short listen still going would take it back when it ends.
    player.previewing = null;
    player.seek(at);
  },
  listen: ({ speed, skipsSilence, hasBoost }) => {
    player?.rate(speed);
    player?.skipSilence(skipsSilence, silences);
    player?.boost(hasBoost);
  },
  loop: ({ from, to }) => player?.loop(from ?? null, to ?? 0),
  preview: ({ from, to }) => player?.preview(from, to),
};
