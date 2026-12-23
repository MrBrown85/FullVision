// A class's To Grade, for the Dashboard: the counts, how long the oldest work has waited, and where grading starts. The
// rules are shared/grader.ts's (GraderWork), so the number is the same here as on every other screen.
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toAssessmentId, toStudentId } from './ids.ts';
import { courseToday, getQuestionsWaiting, getReflectOnFeedback, GraderQuiz, GraderWork, inDemoMode } from './layer.ts';
import { everyone } from './students.ts';
// To move to layer.ts, which others are changing now.
import { courseDayOf } from '../shared/data.ts';
import { refreshCourseFeedback } from '../shared/data-feedback-live.ts';
import { refreshStudentWork } from '../shared/data-student-work.ts';

/** Whether the class's work has come from the server. It is never kept on the device, so offline there may be none. */
export type WorkLoad = 'reading' | 'failed' | 'ready';

const loads = new Map<ClassId, WorkLoad>();
/** The counts of a class that isn't `ready` may leave work out. */
export const readWorkLoad = (classId: ClassId): WorkLoad =>
  inDemoMode() ? 'ready' : (loads.get(classId) ?? 'reading');

/** Asks the server for the work students sent and the questions they asked. Once it has come, a later failure leaves the
 * last counts. Not while the page is locked: nothing is asked for then, and it would look as if nothing waits. */
export async function lookForWork(classId: ClassId): Promise<void> {
  const hadCome = readWorkLoad(classId) === 'ready';
  if (!hadCome) {
    loads.set(classId, 'reading');
    noteChoice();
  }
  const answers = await Promise.all<unknown>([refreshStudentWork(classId), refreshCourseFeedback(classId, {})]);
  if (!hadCome) loads.set(classId, answers.some(answer => fieldsOf(answer)['error']) ? 'failed' : 'ready');
  noteChoice();
}

/** Where grading starts, and the students waiting there: whoever has waited longest comes first. */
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

const DAY = 86_400_000;
const daysSince = (classId: ClassId, time: unknown): number =>
  time ? Math.round((Date.parse(courseToday(classId)) - Date.parse(courseDayOf(classId, textOf(time)))) / DAY) : 0;

/** Work with no time waits behind all the rest. */
const timeOf = (time: unknown): number => (time ? Date.parse(textOf(time)) : Infinity);

function startOf(classId: ClassId, pieces: readonly { readonly aid: string; readonly tograde: number }[]) {
  const [oldest] = pieces
    .filter(({ aid, tograde }) => tograde && !GraderQuiz.work(classId, aid))
    .map(({ aid }) => ({ aid, work: GraderWork.workCounts(classId, aid) }))
    .sort((a, b) => timeOf(a.work.oldest) - timeOf(b.work.oldest) || 0);
  if (!oldest) return null;
  const waited = (id: string) => timeOf(GraderWork.workCounts(classId, oldest.aid, [id]).oldest);
  const students = (oldest.work.ids['tograde'] ?? [])
    .map(id => ({ id, since: waited(id) }))
    .sort((a, b) => a.since - b.since || 0);
  return { assessmentId: toAssessmentId(oldest.aid), studentIds: students.map(({ id }) => toStudentId(id)) };
}

/** Null while the class takes no work: its Send Work or its Student Page is off. */
export const readWorkSummary = kept((classId: ClassId): WorkSummary | null => {
  if (!GraderWork.workOnInClass(classId)) return null;
  const ids = everyone(classId).map(({ id }) => id);
  const counts = GraderWork.classWorkCounts(classId, ids);
  return {
    toGrade: counts.tograde,
    groups: counts.groups,
    revised: counts.revised,
    notReturned: counts.toreturn,
    questions: getReflectOnFeedback(classId) ? getQuestionsWaiting(classId).length : 0,
    returnedThisWeek: GraderWork.returnedThisWeek(classId),
    oldestDays: daysSince(classId, counts.oldest),
    start: startOf(classId, counts.pieces),
  };
});
