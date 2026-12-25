// What a recording's player needs of it: which stretches of each part's file play, and which of them are quiet. The web's is
// recordingPlayer.ts. An app plays the parts itself, from the bytes openSound gives it.
import type { SoundPartId } from './ids.ts';
import './layer.ts';
import { RecordingData } from '../shared/data-recordings.ts';
import { RecordingModel } from '../shared/recording-model.ts';
import type { Cell } from './marks.ts';
import type { RawPart } from './recordings.ts';
import { rawFirst, rawRecording } from './recordings.ts';

/** Quieter than this, out of 100, for this long, is silence. */
const QUIET = 6;
const LONG = 1500;

/** The quiet stretches of a part's file. */
export function silencesOf({ peaks, ms }: RawPart): number[][] {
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

const partsOf = (cell: Cell, isFirst: boolean): readonly RawPart[] => {
  const raw = rawRecording(cell);
  return (raw && ((isFirst && rawFirst(cell, raw)) || raw.parts)) ?? [];
};

/** What shared/audio-player.ts plays, as JSON: `segments`, and each part's quiet stretches. '' with no recording. */
export function readSound(cell: Cell, isFirst: boolean): string {
  const parts = partsOf(cell, isFirst);
  if (!parts.length) return '';
  const silences = Object.fromEntries(parts.map(part => [part.id, silencesOf(part)]));
  return JSON.stringify({ segments: RecordingModel.segments([...parts]), silences });
}

const lettingGo = new Map<string, () => void>();

/** An address to have a part's file from, until `letSoundGo`. Null when it can't be had. */
export async function openSound(cell: Cell, isFirst: boolean, partId: SoundPartId): Promise<string | null> {
  const part = partsOf(cell, isFirst).find(({ id }) => id === partId);
  if (!part) return null;
  try {
    const { url, release } = await RecordingData.openPart(cell.classId, part);
    lettingGo.set(url, release);
    return url;
  } catch {
    return null;
  }
}

export function letSoundGo(address: string): void {
  lettingGo.get(address)?.();
  lettingGo.delete(address);
}
