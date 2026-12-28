// What a student said about the feedback they were given on a piece of work, and the teacher's answer, which only that
// student sees. And the teacher's line for the report on what a student did there.
import type { Cell, Saved } from '../data-api/marks.ts';
import type { Reflection, ReportNote, sendAnswer as sendToday } from '../data-api/reflection.ts';
import { text } from '../layer/reads.ts';
import { may } from './access.ts';
import { readAssessment } from './assessments.ts';
import { kept } from './changes.ts';
import { dayOfMoment } from './classClock.ts';
import { readGradeUnits } from './groups.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { giveTo, refusal } from './marks.ts';
import { layer } from './parts.ts';
import { markOn } from './separate.ts';
import { shortDay } from './waiting.ts';

export type { Reflection, ReportNote } from '../data-api/reflection.ts';

type Said = NonNullable<ReturnType<ReturnType<typeof layer>['feedback']['of']>>;

const saidIn = ({ classId, studentId, assessmentId }: Cell): Said | null =>
  layer().feedback.of(classId, { student: studentId, work: assessmentId });

const saidOn = (classId: ClassId, said: Said['answer']): Reflection['answer'] =>
  said && { words: said.words, day: shortDay(classId, said.at) };

/** What Save as Observation keeps: the student's own words, quoted. */
function observationOf({ classId, assessmentId }: Cell, said: Said): string {
  const [plan, wentWell] = [said.plan?.trim(), said.wentWell?.trim()];
  const title = readAssessment(classId, assessmentId)?.title || 'this work';
  return [plan && `Plan after ${title}: “${plan}”`, wentWell && `Went well: “${wentWell}”`].filter(Boolean).join(' ');
}

const isKept = (cell: Cell, words: string): boolean =>
  layer()
    .observations.list(cell.classId)
    .some(each => each.student === cell.studentId && each.work === cell.assessmentId && each.words === words);

const DAY = 86_400_000;

/** Null for none, where the class doesn't ask for them, and on a reading benchmark. */
export const readReflection = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): Reflection | null => {
    const cell = { classId, studentId, assessmentId };
    const asks = layer().things.read(classId, 'class', classId)?.reflect;
    const said = asks && readAssessment(classId, assessmentId)?.scoring !== 'dibels' ? saidIn(cell) : null;
    if (!said) return null;
    const sent = dayOfMoment(classId, said.sentAt);
    const back = dayOfMoment(classId, markOn(cell).returned.returnedAt ?? '');
    return {
      id: said.id,
      day: shortDay(classId, said.sentAt),
      daysAfter: back && sent && back <= sent ? Math.round((Date.parse(sent) - Date.parse(back)) / DAY) : null,
      makesSense: said.makesSense,
      question: said.question ?? '',
      plan: said.plan ?? '',
      wentWell: said.wentWell ?? '',
      answer: saidOn(classId, said.answer),
      makesSenseNow: said.makesSenseNow === true,
      followUp: said.followUp ?? '',
      followUpAnswer: saidOn(classId, said.followUpAnswer),
      isWaiting: said.isWaiting,
      isKept: isKept(cell, observationOf(cell, said)),
    };
  },
);

const LONGEST_ANSWER = 2000;

/** Sends the teacher's answer to this student alone. */
export function sendAnswer(classId: ClassId, reflectionId: string, answer: string): ReturnType<typeof sendToday> {
  if (!may(classId, 'edit')) return Promise.resolve('not_available');
  const { feedback } = layer();
  const said = feedback.list(classId).find(({ id }) => id === reflectionId);
  if (!said) return Promise.resolve('not_found');
  if (!answer.trim()) return Promise.resolve('invalid');
  const sent = feedback.answer(classId, said.id, answer.slice(0, LONGEST_ANSWER));
  return Promise.resolve(sent ? 'answered' : 'already_answered');
}

/** Keeps the student's plan and what went well as a note on them, once. No report is ever offered it. */
export function keepReflection(cell: Cell): boolean {
  const { classId, studentId, assessmentId } = cell;
  const said = saidIn(cell);
  const words = said ? observationOf(cell, said) : '';
  if (!words || !may(classId, 'edit') || isKept(cell, words)) return true;
  const { observations, today } = layer();
  const note = { type: 'note' as const, context: 'reflection', work: assessmentId, day: today(classId) };
  observations.add(classId, [studentId], { words, ...note });
  return true;
}

/** What a mark can hold with nothing scored or said on it. */
const NO_SCORE: ReadonlySet<string> = new Set(['note', 'separate', 'revision', 'status']);

/** Null where no report quotes one: Complete/Incomplete work, a reading benchmark, and a grade a group shares. */
export const readReportNote = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): ReportNote | null => {
    const scoring = readAssessment(classId, assessmentId)?.scoring;
    if (!scoring || scoring === 'complete' || scoring === 'dibels') return null;
    const unit = readGradeUnits(classId, assessmentId)?.find(({ members }) => members.includes(studentId));
    if (unit?.group) return null;
    const { parts } = markOn({ classId, studentId, assessmentId });
    return {
      text: text(parts['note/']?.put),
      isOff: Object.values(parts).every(({ part }) => NO_SCORE.has(part)),
    };
  },
);

const LONGEST_NOTE = 300;

export function setReportNote(cell: Cell, words: string): Saved {
  const { classId, studentId, assessmentId } = cell;
  const why = refusal(cell) ?? (readReportNote(classId, studentId, assessmentId)?.isOff === false ? null : 'not found');
  const put = words.replace(/\s+/g, ' ').trim().slice(0, LONGEST_NOTE).trim();
  return giveTo(cell, why, [{ part: 'note', put }]);
}
