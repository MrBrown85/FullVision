// A class's To Grade, for the Dashboard: the counts, how long the oldest work has waited, and where grading starts. All of
// it comes with the class, so with the class here nothing is left to load.
import { readAssessments } from './assessments.ts';
import { questionsIn } from './asking.ts';
import { kept } from './changes.ts';
import { dayOfMoment } from './classClock.ts';
import type { ClassId, AssessmentId, StudentId } from './ids.ts';
import { couldNotOpen, isHere } from './open.ts';
import { idsIn } from './overall.ts';
import { layer } from './parts.ts';
import { isOffline } from './saving.ts';
import { markOn } from './separate.ts';
import { lookAgain } from './studentWork.ts';
import { takesRevisions, thoseAt } from './waiting.ts';
import { stacksIn } from './workStacks.ts';
import { classCounts } from './workCounts.ts';

/** Whether what a class's counts are made of has come from the server: `partial` when only some quiz answers didn't,
 * `more` when some pieces are still to be asked about, `off` when all has for a class that takes no work, whose quizzes
 * still count. The work is never kept on the device, so offline there may be none. */
export type WorkLoad = 'off' | 'reading' | 'failed' | 'partial' | 'more' | 'ready';

/** Where grading starts, and the students waiting there in the order they sent their work. */
export interface GradingStart {
  readonly assessmentId: AssessmentId;
  readonly studentIds: readonly StudentId[];
}

export interface WorkSummary {
  /** Work in and not graded. A pair or group graded together counts once. */
  readonly toGrade: number;
  /** Of those: pairs and groups, and work sent in again. */
  readonly groups: number;
  readonly revised: number;
  /** Grades the students can't see yet. */
  readonly notReturned: number;
  readonly questions: number;
  readonly returnedThisWeek: number;
  /** How many days the oldest work to grade has waited, by the class's own days. */
  readonly oldestDays: number;
  /** Null when nothing waits but quizzes, which the Grader doesn't open. */
  readonly start: GradingStart | null;
}

export const readWorkLoad = (classId: ClassId): WorkLoad =>
  isHere(classId) ? 'ready' : couldNotOpen(classId) ? 'failed' : 'reading';

/** Asks the server what is new. With no answer the last counts stand: the sync dot says so. */
export const lookForWork = lookAgain;

/** The class is asked for again and again while it is open (sending.ts), quizzes and their answers with it. */
export const lookForNewWork = (_classId: ClassId): Promise<void> => Promise.resolve();

export const lookForQuizAnswers = (_classId: ClassId): Promise<void> => Promise.resolve();

export const hasMoreToAsk = (_classId: ClassId): boolean => false;

/** Whether the server can be asked at all. */
export const canLook = (): boolean => !isOffline();

const DAY = 86_400_000;

const daysBetween = (from: string, to: string): number => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

/** Grades given back in the last seven days, by the class's own days. */
function returnedThisWeek(classId: ClassId): number {
  const today = layer().today(classId);
  const isRecent = (at: string | null): boolean => {
    const days = at ? daysBetween(dayOfMoment(classId, at), today) : -1;
    return days >= 0 && days < 7;
  };
  return readAssessments(classId)
    .flatMap(({ id }) => thoseAt(classId, id, idsIn(classId), 'returned').map(studentId => ({ id, studentId })))
    .filter(({ id, studentId }) =>
      isRecent(markOn({ classId, studentId, assessmentId: id }).returned.returnedAt ?? null),
    ).length;
}

/** The newest stack of work, as the Inbox has them. A quiz isn't opened in the Grader. */
function startOf(classId: ClassId): GradingStart | null {
  const [first] = stacksIn(classId).filter(({ quiz }) => !quiz);
  return first ? { assessmentId: first.assessmentId, studentIds: first.studentIds } : null;
}

/** Null with nothing to say: the Student Page is off, or Send Work is and no quiz answer waits. With Send Work off only
 * quizzes are to grade, and every grade not returned still counts. */
export const readWorkSummary = kept((classId: ClassId): WorkSummary | null => {
  if (!layer().things.read(classId, 'class', classId)?.studentPage) return null;
  const takesWork = takesRevisions(classId);
  const all = classCounts(classId);
  const waiting = all.filter(({ isQuiz, toGrade }) => toGrade && (takesWork || isQuiz));
  if (!takesWork && !waiting.length) return null;
  const sum = (counts: readonly number[]): number => counts.reduce((total, count) => total + count, 0);
  const oldest = waiting.reduce(
    (first, each) => (each.oldest && (!first || each.oldest < first) ? each.oldest : first),
    '',
  );
  return {
    toGrade: sum(waiting.map(({ toGrade }) => toGrade)),
    groups: sum(waiting.map(({ groups }) => groups)),
    revised: sum(waiting.map(({ revised }) => revised)),
    notReturned: sum(all.map(({ toReturn }) => toReturn)),
    questions: takesWork ? questionsIn(classId).length : 0,
    returnedThisWeek: returnedThisWeek(classId),
    oldestDays: oldest ? daysBetween(dayOfMoment(classId, oldest), layer().today(classId)) : 0,
    start: startOf(classId),
  };
});
