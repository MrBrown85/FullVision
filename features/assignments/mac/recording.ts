// What a student or a group recorded, to play in an open card on the Mac, and whose Listen to All plays.
import type { AssessmentId, ClassId, SoundPartId, StudentId } from '../../../data-api/ids.ts';
import { readRecordingShown, toListenTo } from '../model/recording.ts';

interface CardSoundPart {
  readonly id: SoundPartId;
  /** "Opening · Priya". */
  readonly words: string;
  readonly colour: string;
  /** Where in the whole it starts, in milliseconds. */
  readonly from: number;
}

interface CardSoundBar {
  /** Out of 100. */
  readonly height: number;
  readonly colour: string;
}

export interface CardSound {
  /** Every member of a group has the same one. */
  readonly id: SoundPartId;
  readonly whose: string;
  readonly length: number;
  /** "8:57", or "8:57 (3:57 over)". */
  readonly total: string;
  readonly parts: readonly CardSoundPart[];
  readonly bars: readonly CardSoundBar[];
  /** "2 Also Sent". '' for nothing beside it. */
  readonly also: string;
}

export interface HeardSound {
  readonly studentId: StudentId;
  readonly sound: CardSound;
}

/** Null with none sent. */
export const readCardSound = (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): CardSound | null =>
  readRecordingShown(classId, studentId, assessmentId);

/** Listen to All: those still to grade, in the order given, a group's once. */
export const soundsToHear = (
  classId: ClassId,
  assessmentId: AssessmentId,
  toGrade: readonly StudentId[],
): readonly HeardSound[] =>
  toListenTo(classId, assessmentId, toGrade).flatMap(studentId => {
    const sound = readCardSound(classId, studentId, assessmentId);
    return sound ? [{ studentId, sound }] : [];
  });
