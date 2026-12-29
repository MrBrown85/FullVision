// The sentence a student's report comment would make of the Note for the Report, worded by today's comment engine
// (shared/comment-bank-engine.ts), which loads the first time it is asked for.
import { kept } from './changes.ts';
import { fieldsOf, textOf } from './check.ts';
import type { Facts } from './commentEngine.ts';
import { commentBank, engine, readEngineState } from './commentEngine.ts';
import { rowOf } from './commentFacts.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import './layer.ts';
import type { Cell } from './marks.ts';
import { pieceOf } from './piece.ts';
import { ReportScores } from '../shared/report-scores.ts';

/** The skill the piece shows, which the sentence names when there is no note. From all work, as the Grader is the
    teacher's own page. '' for none. */
const readSkill = kept((classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): string => {
  const student = { ...fieldsOf(rowOf(classId, studentId)), id: studentId };
  const skills: string[] = [];
  ReportScores.withReportScores('grader', () => {
    const facts: Facts = commentBank().facts(classId, student, '');
    const piece = facts.work.find(({ id }) => id === assessmentId);
    skills.push((piece && commentBank().bestPieceSkillOf(facts, piece)?.skill) || '');
  });
  return skills[0] ?? '';
});

export interface NoteRead {
  /** "Her best piece was ‘Lab 3’, where she compared two cells." */
  readonly sentence: string;
  /** False for a note that doesn't start with what the student did: it is saved, and the sentence leaves it out. */
  readonly isUsed: boolean;
}

/** `note`: as it is typed. Null until the engine is here, or for a piece with no title. */
export function readNoteRead({ classId, studentId, assessmentId }: Cell, note: string): NoteRead | null {
  const student = rowOf(classId, studentId);
  if (readEngineState() !== 'here' || !student) return null;
  const typed = note.trim();
  const title = textOf(pieceOf(classId, assessmentId)?.['title']);
  const skill = typed ? '' : readSkill(classId, studentId, assessmentId);
  const sentence = engine().bestPieceSentence(student, { title, note, skill });
  // Its own quotes turn single, inside the ones it is said in.
  return sentence
    ? {
        sentence: sentence.replaceAll('“', '‘').replaceAll('”', '’'),
        isUsed: !typed || engine().startsPastTense(typed),
      }
    : null;
}
