// What a student wrote of themselves in About Me and the Goal Check-In.
import type { Answer } from '../data-api/commentVoice.ts';
import { answersIn } from '../data-api/commentVoice.ts';
import { kept } from './changes.ts';
import type { ClassId, StudentId } from './ids.ts';
import { entriesOf } from './voiceEntries.ts';

export type * from '../data-api/commentVoice.ts';

/** The newest of each, whichever report is open. */
export const readAnswers = kept((classId: ClassId, studentId: StudentId): readonly Answer[] =>
  answersIn(entriesOf(classId, studentId)),
);

/** They come with the class. */
export const loadAnswers = async (_classId: ClassId): Promise<unknown> => undefined;
