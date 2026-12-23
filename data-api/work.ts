// A class's To Grade, for the Dashboard: the counts, how long the oldest work has waited, and where grading starts. The
// rules are shared/grader.ts's (GraderWork), so the number is the same here as on every other screen.
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toAssessmentId, toStudentId } from './ids.ts';
import {
  _fbRead,
  _gradeReturnsLoaded,
  _refreshGradeReturnsSoon,
  _workRead,
  courseDayOf,
  courseToday,
  getQuestionsWaiting,
  getReflectOnFeedback,
  getStudentSubmission,
  GraderQuiz,
  GraderWork,
  inDemoMode,
  isSupabaseDegraded,
  refreshCourseFeedback,
  refreshStudentWork,
} from './layer.ts';
import { readQuizAnswers } from './quizAnswers.ts';
import { pieceOf } from './piece.ts';
import { isOffline } from './saving.ts';
import { everyone } from './students.ts';

/** Whether everything a class's counts are made of has come from the server. The work is never kept on the device, so
 * offline there may be none. */
export type WorkLoad = 'reading' | 'failed' | 'ready';

const loads = new Map<ClassId, WorkLoad>();
/** The counts of a class that isn't `ready` may leave work out. */
export const readWorkLoad = (classId: ClassId): WorkLoad =>
  inDemoMode() ? 'ready' : (loads.get(classId) ?? 'reading');

/** Whether one kind of read has ever answered for the class. */
const hasCome = (reads: unknown, classId: ClassId): boolean => Boolean(fieldsOf(fieldsOf(reads)[classId])['at']);

/** Reads all four parts: the work, the questions, which grades are returned, and the quiz answers. Offline a read can be
 * skipped without an error, so what tells is what has come. */
async function readParts(classId: ClassId): Promise<boolean> {
  await refreshStudentWork(classId);
  // It also says whether the class takes work, and which pieces may be quizzes.
  if (!hasCome(_workRead, classId) || !GraderWork.workOnInClass(classId)) return false;
  const [hasQuizzes] = await Promise.all<unknown>([
    readQuizAnswers(classId),
    refreshCourseFeedback(classId, {}),
    _gradeReturnsLoaded(classId) || _refreshGradeReturnsSoon(classId),
  ]);
  return hasQuizzes === true && hasCome(_fbRead, classId) && _gradeReturnsLoaded(classId);
}

/** Whether the server can be asked at all. When it can again, look again: until then a look says `failed`. */
export const canLook = (): boolean => !isOffline() && !isSupabaseDegraded();

/** Asks the server for everything the counts are made of. Once it has all come, a later failure leaves the last counts.
 * Not while the page is locked: nothing is asked for then. */
export async function lookForWork(classId: ClassId): Promise<void> {
  if (readWorkLoad(classId) === 'ready') {
    await Promise.all([refreshStudentWork(classId), refreshCourseFeedback(classId, {})]);
  } else {
    loads.set(classId, 'reading');
    noteChoice();
    if (await readParts(classId)) loads.set(classId, 'ready');
    // Not over a later look that has it all.
    else if (loads.get(classId) === 'reading') loads.set(classId, 'failed');
  }
  noteChoice();
  // Later answers, and a quiz added on another device.
  GraderQuiz.load(classId, noteChoice);
}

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

const DAY = 86_400_000;
const daysSince = (classId: ClassId, time: unknown): number =>
  time ? Math.round((Date.parse(courseToday(classId)) - Date.parse(courseDayOf(classId, textOf(time)))) / DAY) : 0;

/** Work with no time waits behind all the rest. */
const timeOf = (time: unknown): number => (time ? Date.parse(textOf(time)) : Infinity);

/** One assessment's work to grade: whoever sent theirs first comes first, and a student with none of their own goes by
 * their group's. `since` is when the first of it was sent. */
function stackOf(classId: ClassId, assessmentId: AssessmentId) {
  const waiting = (GraderWork.workCounts(classId, assessmentId).ids['tograde'] ?? []).map(id => {
    const own = fieldsOf(getStudentSubmission(classId, id, assessmentId));
    const sent = own['sent_at'] || own['created_at'];
    return { id, sent, at: timeOf(sent || GraderWork.workCounts(classId, assessmentId, [id]).oldest) };
  });
  return {
    since: Math.min(...waiting.filter(({ sent }) => sent).map(({ at }) => at)),
    title: textOf(fieldsOf(pieceOf(classId, assessmentId))['title']) || 'Untitled',
    assessmentId,
    studentIds: waiting.sort((a, b) => a.at - b.at || 0).map(({ id }) => toStudentId(id)),
  };
}

/** The newest stack of work, as the Inbox orders them (Colin, Nov 25 2026): by how long its oldest work has waited. */
function startOf(classId: ClassId, pieces: readonly { readonly aid: string; readonly tograde: number }[]) {
  const [first] = pieces
    .filter(({ aid, tograde }) => tograde && !GraderQuiz.work(classId, aid))
    .map(({ aid }) => stackOf(classId, toAssessmentId(aid)))
    .sort((a, b) => b.since - a.since || (a.title < b.title ? -1 : Number(a.title > b.title)));
  return first ? { assessmentId: first.assessmentId, studentIds: first.studentIds } : null;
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
