// What an app's own player needs of a recording: which stretches of each part's file play, which of them are quiet, and the
// file's bytes. The web's is recordingPlayer.ts.
import '../data-api/layer.ts';
import type { Cell } from '../data-api/marks.ts';
import type { RawPart } from '../data-api/soundParts.ts';
import { silencesOf } from '../data-api/soundParts.ts';
import { RecordingModel } from '../shared/recording-model.ts';
import type { SoundPartId } from './ids.ts';
import { firstSent, rawFirst, rawRecording, soundFile } from './recorded.ts';
import type { Handin } from './sentWork.ts';

function soundOf(cell: Cell, isFirst: boolean): { readonly sent: Handin; readonly parts: readonly RawPart[] } | null {
  const raw = rawRecording(cell);
  if (!raw) return null;
  const first = isFirst ? rawFirst(cell, raw) : null;
  return { sent: (first && firstSent(cell, raw)) ?? raw.sent, parts: first ?? raw.parts };
}

/** What shared/audio-player.ts plays, as JSON: `segments`, and each part's quiet stretches. '' with no recording. */
export function readSound(cell: Cell, isFirst: boolean): string {
  const { parts } = soundOf(cell, isFirst) ?? { parts: [] };
  if (!parts.length) return '';
  const silences = Object.fromEntries(parts.map(part => [part.id, silencesOf(part)]));
  return JSON.stringify({ segments: RecordingModel.segments([...parts]), silences });
}

/** An address to have a part's file from, until `letSoundGo`. Null when it can't be had. */
export async function openSound(cell: Cell, isFirst: boolean, partId: SoundPartId): Promise<string | null> {
  const sound = soundOf(cell, isFirst);
  if (!sound?.parts.some(({ id }) => id === partId)) return null;
  try {
    return URL.createObjectURL(await soundFile(cell.classId, sound.sent, partId));
  } catch {
    return null;
  }
}

export const letSoundGo = (address: string): void => URL.revokeObjectURL(address);
