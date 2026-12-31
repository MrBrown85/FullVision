// The sentence a student's report comment would make of the Note for the Report, worded by today's comment engine
// (shared/comment-bank-engine.ts), which loads the first time it is asked for.
import type { Cell } from './marks.ts';
import { readAssessment } from './assessments.ts';
import { kept } from './changes.ts';
import { commentBank, engine, readEngineState } from './commentEngine.ts';
import { rowOf } from './commentFacts.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';

export interface NoteRead {
  /** "Her best piece was ‘Lab 3’, where she compared two cells." */
  readonly sentence: string;
  /** False for a note that doesn't start with what the student did: it is saved, and the sentence leaves it out. */
  readonly isUsed: boolean;
}

/** The skill the piece shows, which the sentence names when there is no note. From all work, as the Grader is the
    teacher's own page. '' for none. */
const readSkill = kept((classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): string => {
  const student = rowOf(classId, studentId);
  const facts = student && commentBank().facts(classId, student, '');
  const piece = facts?.work.find(({ id }) => id === assessmentId);
  return (facts && piece && commentBank().bestPieceSkillOf(facts, piece)?.skill) || '';
});

/** `note`: as it is typed. Null until the engine is here, or for a piece with no title. */
export function readNoteRead({ classId, studentId, assessmentId }: Cell, note: string): NoteRead | null {
  const student = rowOf(classId, studentId);
  if (readEngineState() !== 'here' || !student) return null;
  const typed = note.trim();
  const title = readAssessment(classId, assessmentId)?.title ?? '';
  const sentence = engine().bestPieceSentence(student, {
    title,
    note,
    skill: typed ? '' : readSkill(classId, studentId, assessmentId),
  });
  // Its own quotes turn single, inside the ones it is said in.
  return sentence
    ? {
        sentence: sentence.replaceAll('“', '‘').replaceAll('”', '’'),
        isUsed: !typed || engine().startsPastTense(typed),
      }
    : null;
}
