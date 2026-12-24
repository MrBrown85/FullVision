// Plays a recording's parts one after another as one sound, from this device: each part's file is fetched when it is
// needed. A part this device can't play is converted here (shared/audio-player.ts).
import './layer.ts';
import '../shared/audio-timeline.ts';
import '../shared/audio-squeeze.ts';
import '../shared/audio-output.ts';
import { AudioPlayer } from '../shared/audio-player.ts';
import { RecordingData } from '../shared/data-recordings.ts';
import { RecordingModel } from '../shared/recording-model.ts';
import type { Cell } from './marks.ts';
import type { ListeningWays, RawPart } from './recordings.ts';
import { rawFirst, rawRecording } from './recordings.ts';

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
  /** Stops, and lets the sound go. */
  readonly close: () => void;
}

interface Heard {
  /** At each frame as it plays, and after each jump. */
  readonly onTime: (at: number) => void;
  readonly onEnd: () => void;
  /** `words`: why it can't be played. */
  readonly onFail: (words: string) => void;
}

/** Quieter than this, out of 100, for this long, is silence. */
const QUIET = 6;
const LONG = 1500;

/** The quiet stretches of a part's file. */
function silencesOf({ peaks, ms }: RawPart): number[][] {
  const each = peaks.length ? ms / peaks.length : 0;
  const found: number[][] = [];
  let from = -1;
  for (const [i, loud] of [...peaks, Infinity].entries()) {
    if (loud < QUIET && from < 0) from = i;
    if (loud >= QUIET && from >= 0) {
      if ((i - from) * each >= LONG) found.push([Math.round(from * each), Math.round(i * each)]);
      from = -1;
    }
  }
  return found;
}

interface Opened {
  readonly url: string;
  readonly release: () => void;
}

/** Fetches each part's file once, and lets them all go at the end. */
function filesOf({ classId }: Cell) {
  const opened = new Map<string, Promise<Opened>>();
  const open = (part: RawPart): Promise<string> => {
    const has = opened.get(part.id) ?? RecordingData.openPart(classId, part);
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

/** Null when the recording is gone. `isFirst`: the one sent the first time. */
export function openPlayer(cell: Cell, isFirst: boolean, { onTime, onEnd, onFail }: Heard): RecordingPlayer | null {
  const raw = rawRecording(cell);
  const parts = raw && ((isFirst && rawFirst(cell, raw)) || raw.parts);
  if (!parts?.length) return null;
  const files = filesOf(cell);
  const player = AudioPlayer.create({ segments: RecordingModel.segments([...parts]), urlOf: files.open });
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
    close: () => {
      player.destroy();
      files.letGo();
    },
  };
}
