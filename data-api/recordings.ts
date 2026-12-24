// Recordings students hand in, as a card says them.
import { kept } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { ClassId } from './ids.ts';
import './layer.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import '../shared/recording-model.ts';
import '../shared/data-recordings-live.ts';
import { RecordingData } from '../shared/data-recordings.ts';

/** By assessment, for work that takes a recording: how many minutes of listening are still to grade. */
export const readListening = kept((classId: ClassId): Readonly<Record<string, number>> =>
  Object.fromEntries(
    listOf(getAssessments(classId))
      .map(row => textOf(fieldsOf(row)['id']))
      .filter(id => RecordingData.settings(classId, id).takesRecording)
      .map(id => [id, Math.round(numberOf(RecordingData.minutes(classId, id)) ?? 0)]),
  ),
);
