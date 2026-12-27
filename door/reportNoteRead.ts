// The sentence a student's report comment would make of the Note for the Report, worded by today's comment engine
// (teacher/comment-bank.ts), which loads the first time it is asked for.
import { engine, readEngineState } from '../data-api/commentEngine.ts';
import type { Cell } from '../data-api/marks.ts';
import type { NoteRead } from '../data-api/reportNoteRead.ts';
import { readAssessment } from './assessments.ts';
import { layer } from './parts.ts';

export type { NoteRead } from '../data-api/reportNoteRead.ts';

/** `note`: as it is typed. Null until the engine is here, or for a piece with no title. */
export function readNoteRead({ classId, studentId, assessmentId }: Cell, note: string): NoteRead | null {
  const student = layer()
    .students.list(classId)
    .find(({ id }) => id === studentId);
  if (readEngineState() !== 'here' || !student) return null;
  const typed = note.trim();
  const title = readAssessment(classId, assessmentId)?.title ?? '';
  // The skill the piece shows is worked out from the whole report's facts, which come with Write Comments.
  const sentence = engine().bestPieceSentence(student, { title, note, skill: '' });
  // Its own quotes turn single, inside the ones it is said in.
  return sentence
    ? {
        sentence: sentence.replaceAll('“', '‘').replaceAll('”', '’'),
        isUsed: !typed || engine().startsPastTense(typed),
      }
    : null;
}
