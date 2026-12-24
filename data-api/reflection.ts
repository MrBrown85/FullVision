// What a student said about the feedback they were given on a piece of work, and the teacher's answer, which only that
// student sees. And the teacher's line for the report on what a student did there.
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, oneOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { REFLECTION_OBS_CONTEXT } from '../shared/constants.ts';
import { addQuickOb, getQuickObs } from '../shared/data-observations.ts';
import { answerReflection, getStudentReflections } from '../shared/data-reflect.ts';
import { getScoreReportNote } from '../shared/data-report-notes.ts';
import { getGradeReturn } from '../shared/data-draft-returned.ts';
import { getScores } from '../shared/data-shape-upgrades.ts';
import { formatShortDate } from '../shared/data-utilities.ts';
import { courseDayOf } from '../shared/data.ts';
import { Grader } from '../shared/grader.ts';
import { readAssessment } from './assessments.ts';
import { readGradeUnits } from './groups.ts';
import type { Cell, Saved } from './marks.ts';
import { refusal, save } from './marks.ts';
import { pieceOf } from './piece.ts';

/** Words said, and the day. */
interface SaidOn {
  readonly words: string;
  /** "Nov 5", '' when it isn't known. */
  readonly day: string;
}

export interface Reflection {
  readonly id: string;
  /** "Nov 4". */
  readonly day: string;
  /** Days after the grade was returned. Null when that isn't known, or it was returned again since. */
  readonly daysAfter: number | null;
  /** False: they are not sure about the feedback, and ask. */
  readonly makesSense: boolean;
  readonly question: string;
  readonly plan: string;
  readonly wentWell: string;
  readonly answer: SaidOn | null;
  /** What they said of that answer. */
  readonly makesSenseNow: boolean;
  readonly followUp: string;
  readonly followUpAnswer: SaidOn | null;
  /** A question has no answer yet. */
  readonly isWaiting: boolean;
  /** Their plan and what went well are kept as an observation already. */
  readonly isKept: boolean;
}

const dayIn = (classId: ClassId, time: unknown): string => (time ? textOf(courseDayOf(classId, textOf(time))) : '');
const saidOn = (classId: ClassId, words: unknown, time: unknown): SaidOn | null =>
  words ? { words: textOf(words), day: textOf(formatShortDate(dayIn(classId, time))) } : null;

const rowOf = ({ classId, studentId, assessmentId }: Cell): Fields | null =>
  listOf(getStudentReflections(classId, studentId))
    .map(fieldsOf)
    .find(each => each['assessment_id'] === assessmentId) ?? null;

/** What Save as Observation keeps: the student's own words, quoted. */
function observationOf({ classId, assessmentId }: Cell, row: Fields): string {
  const [plan, wentWell] = [textOf(row['plan']).trim(), textOf(row['went_well']).trim()];
  const title = readAssessment(classId, assessmentId)?.title || 'this work';
  return [plan && `Plan after ${title}: “${plan}”`, wentWell && `Went well: “${wentWell}”`].filter(Boolean).join(' ');
}

function isKept(cell: Cell, row: Fields): boolean {
  const words = observationOf(cell, row);
  const had = listOf(fieldsOf(getQuickObs(cell.classId))[cell.studentId]).map(fieldsOf);
  return had.some(
    each => each['text'] === words && fieldsOf(each['assignmentContext'])['assessmentId'] === cell.assessmentId,
  );
}

const DAY = 86_400_000;

/** Null for none, where the class doesn't ask for them, and on a reading benchmark. */
export const readReflection = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): Reflection | null => {
    const cell = { classId, studentId, assessmentId };
    const row = readAssessment(classId, assessmentId)?.scoring === 'dibels' ? null : rowOf(cell);
    if (!row) return null;
    const sent = dayIn(classId, row['sent_at']);
    const back = dayIn(classId, fieldsOf(getGradeReturn(classId, studentId, assessmentId))['returned_at']);
    return {
      id: textOf(row['id']),
      day: textOf(formatShortDate(sent)),
      daysAfter: back && sent && back <= sent ? Math.round((Date.parse(sent) - Date.parse(back)) / DAY) : null,
      makesSense: row['makes_sense'] !== 'not_sure',
      question: textOf(row['question']),
      plan: textOf(row['plan']),
      wentWell: textOf(row['went_well']),
      answer: saidOn(classId, row['answer'], row['answered_at']),
      makesSenseNow: row['sense_now'] === 'yes',
      followUp: textOf(row['follow_up']),
      followUpAnswer: saidOn(classId, row['follow_up_answer'], row['follow_up_answered_at']),
      isWaiting: Boolean(row['waiting']),
      isKept: isKept(cell, row),
    };
  },
);

/** What became of an answer. */
type Answered = 'answered' | 'invalid' | 'already_answered' | 'not_found' | 'not_available' | 'failed';
const ANSWERED: readonly Answered[] = ['answered', 'invalid', 'already_answered', 'not_found', 'not_available'];

/** Sends the teacher's answer to this student alone. */
export async function sendAnswer(classId: ClassId, reflectionId: string, answer: string): Promise<Answered> {
  if (!may(classId, 'edit')) return 'not_available';
  const said = fieldsOf(await answerReflection(classId, reflectionId, answer.slice(0, 2000), crypto.randomUUID()));
  noteChoice();
  return oneOf(said['result'], ANSWERED) ?? 'failed';
}

/** Keeps the student's plan and what went well as a note on them, once. No report is ever offered it. False when this
    device has no room. */
export function keepReflection(cell: Cell): boolean {
  const { classId, studentId, assessmentId } = cell;
  const row = rowOf(cell);
  const words = row && observationOf(cell, row);
  if (!words || !may(classId, 'edit') || isKept(cell, row)) return true;
  const work = { assessmentId, assessmentTitle: readAssessment(classId, assessmentId)?.title ?? '' };
  return addQuickOb(classId, studentId, words, [], 'note', REFLECTION_OBS_CONTEXT, work) !== false;
}

/** The Note for the Report. */
export interface ReportNote {
  readonly text: string;
  /** It is saved with the score, so it waits for one, or for a comment. */
  readonly isOff: boolean;
}

/** Null where no report quotes one: Complete/Incomplete work, a reading benchmark, and a grade a group shares. */
export const readReportNote = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): ReportNote | null => {
    const scoring = readAssessment(classId, assessmentId)?.scoring;
    if (!pieceOf(classId, assessmentId) || scoring === 'complete' || scoring === 'dibels') return null;
    const unit = readGradeUnits(classId, assessmentId)?.find(({ members }) => members.includes(studentId));
    if (unit?.group) return null;
    const entries = listOf(fieldsOf(getScores(classId))[studentId]).map(fieldsOf);
    return {
      text: textOf(getScoreReportNote(classId, studentId, assessmentId)),
      isOff: !entries.some(each => each['assessmentId'] === assessmentId),
    };
  },
);

export function setReportNote(cell: Cell, text: string): Saved {
  const { classId, studentId, assessmentId } = cell;
  const why = refusal(cell) ?? (readReportNote(classId, studentId, assessmentId)?.isOff === false ? null : 'not found');
  return save(cell, why, () => Grader.setReportNote(classId, studentId, assessmentId, text));
}
