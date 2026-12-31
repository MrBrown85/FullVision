// Plays the recording a student is graded on, from the files kept with their hand-in.
import '../data-api/layer.ts';
import type { Cell } from '../data-api/marks.ts';
import type { RawPart } from '../data-api/soundParts.ts';
import type { Heard, Opened, RecordingPlayer } from '../data-api/soundPlayer.ts';
import { playerOf } from '../data-api/soundPlayer.ts';
import { AudioPlayer } from '../shared/audio-player.ts';
import type { ClassId } from './ids.ts';
import { rawRecording, soundFile } from './recorded.ts';
import type { Handin } from './sentWork.ts';

export type { RecordingPlayer } from '../data-api/soundPlayer.ts';

/** The player is told which file an address stands for, so that it can convert one this device can't play. */
async function openPart(classId: ClassId, sent: Handin, part: RawPart): Promise<Opened> {
  const file = await soundFile(classId, sent, part.id);
  const url = URL.createObjectURL(file);
  AudioPlayer.remember(url, file);
  return {
    url,
    release: () => {
      AudioPlayer.forget(url);
      URL.revokeObjectURL(url);
    },
  };
}

/** Null when the recording is gone. `isFirst`: the one sent the first time. */
export function openPlayer(cell: Cell, isFirst: boolean, heard: Heard): RecordingPlayer | null {
  const raw = (isFirst && rawRecording(cell, true)) || rawRecording(cell);
  if (!raw?.parts.length) return null;
  return playerOf(raw.parts, part => openPart(cell.classId, raw.sent, part), heard);
}
