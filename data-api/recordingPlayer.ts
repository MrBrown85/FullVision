// Plays the recording a student is graded on (soundPlayer.ts).
import './layer.ts';
import { RecordingData } from '../shared/data-recordings.ts';
import type { Cell } from './marks.ts';
import { rawFirst, rawRecording } from './recordings.ts';
import type { Heard, RecordingPlayer } from './soundPlayer.ts';
import { playerOf } from './soundPlayer.ts';

export type { RecordingPlayer } from './soundPlayer.ts';

/** Null when the recording is gone. `isFirst`: the one sent the first time. */
export function openPlayer(cell: Cell, isFirst: boolean, heard: Heard): RecordingPlayer | null {
  const raw = rawRecording(cell);
  const parts = raw && ((isFirst && rawFirst(cell, raw)) || raw.parts);
  return parts?.length ? playerOf(parts, part => RecordingData.openPart(cell.classId, part), heard) : null;
}
