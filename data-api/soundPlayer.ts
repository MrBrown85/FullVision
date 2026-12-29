// Plays a recording's parts one after another as one sound, from this device: each part's file is fetched when it is
// needed. A part this device can't play is converted here (shared/audio-player.ts).
import { fieldsOf } from './check.ts';
import './layer.ts';
import '../shared/audio-timeline.ts';
import '../shared/audio-squeeze.ts';
import '../shared/audio-output.ts';
import { AudioPlayer } from '../shared/audio-player.ts';
import { RecordingModel } from '../shared/recording-model.ts';
import type { ListeningWays, RawPart } from './soundParts.ts';
import { silencesOf } from './soundParts.ts';

/** Times are in milliseconds, from the start of the whole recording. */
export interface RecordingPlayer {
  readonly time: () => number;
  readonly isPlaying: () => boolean;
  readonly play: () => void;
  readonly pause: () => void;
  /** Goes there, and ends any short listen. */
  readonly seek: (at: number) => void;
  readonly listen: (ways: ListeningWays) => void;
  /** Over and over between two times. Null to stop. */
  readonly loop: (range: { readonly from: number; readonly to: number } | null) => void;
  /** A short listen, then back to where it was, playing or not. */
  readonly preview: (from: number, to: number) => void;
  /** What the lock screen says, over its own play, pause and ten seconds either way. */
  readonly onLockScreen: (words: { readonly title: string; readonly artist: string }) => void;
  /** Stops, and lets the sound go. */
  readonly close: () => void;
}

export interface Heard {
  /** At each frame as it plays, and after each jump. */
  readonly onTime: (at: number) => void;
  readonly onEnd: () => void;
  /** `words`: why it can't be played. */
  readonly onFail: (words: string) => void;
}

/** A part's file, at an address until it is let go. */
export interface Opened {
  readonly url: string;
  readonly release: () => void;
}

/** Fetches each part's file once, and lets them all go at the end. */
function filesOf(openPart: (part: RawPart) => Promise<Opened>) {
  const opened = new Map<string, Promise<Opened>>();
  const open = (part: RawPart): Promise<string> => {
    const has = opened.get(part.id) ?? openPart(part);
    opened.set(part.id, has);
    // One that didn't come is asked for again at the next press.
    return has.then(
      ({ url }) => url,
      (failed: unknown) => {
        opened.delete(part.id);
        throw failed;
      },
    );
  };
  const letGo = () => {
    for (const file of opened.values())
      file.then(
        ({ release }) => release(),
        () => undefined,
      );
  };
  return { open, letGo };
}

export function playerOf(
  parts: readonly RawPart[],
  openPart: (part: RawPart) => Promise<Opened>,
  { onTime, onEnd, onFail }: Heard,
): RecordingPlayer {
  const files = filesOf(openPart);
  const partOf = (id: unknown): RawPart => {
    const part = parts.find(each => each.id === id);
    if (!part) throw new Error('not_found');
    return part;
  };
  const segments = RecordingModel.segments([...parts]);
  const player = AudioPlayer.create({ segments, urlOf: part => files.open(partOf(fieldsOf(part)['id'])) });
  const silences = Object.fromEntries(parts.map(part => [part.id, silencesOf(part)]));
  player.on('time', onTime);
  player.on('end', onEnd);
  player.on('error', (failed: unknown) => onFail(failed instanceof Error ? failed.message : ''));
  const seek = (at: number) => {
    // A short listen still going would take it back when it ends.
    player.previewing = null;
    player.seek(at);
  };
  return {
    time: () => player.time(),
    isPlaying: () => player.playing(),
    play: () => {
      player.play().catch(reportError);
    },
    pause: () => player.pause(),
    seek,
    listen: ({ speed, skipsSilence, hasBoost }) => {
      player.rate(speed);
      player.skipSilence(skipsSilence, silences);
      player.boost(hasBoost);
    },
    loop: range => {
      player.loop(range?.from ?? null, range?.to ?? 0);
    },
    preview: (from, to) => player.preview(from, to),
    onLockScreen: words => player.mediaSession(words),
    close: () => {
      player.destroy();
      files.letGo();
    },
  };
}
