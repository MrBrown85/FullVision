// A class's To Grade, for the Dashboard: the counts, how long the oldest work has waited, and where grading starts. The
// rules are shared/grader.ts's (GraderWork), so the number is the same here as on every other screen.
import { kept, noteChoice, onChange } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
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
  getReturnSettings,
  getStudents,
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
import { isLocked } from './open.ts';
import { isOffline } from './saving.ts';
import { everyone } from './students.ts';

/** Whether what a class's counts are made of has come from the server: `partial` when only some quiz answers didn't, `off`
 * for a class that takes no work. The work is never kept on the device, so offline there may be none. */
export type WorkLoad = 'off' | 'reading' | 'failed' | 'partial' | 'ready';

const loads = new Map<ClassId, WorkLoad>();
/** It takes work now, and didn't when it was looked at. */
const isTurnedOn = (classId: ClassId): boolean => loads.get(classId) === 'off' && GraderWork.workOnInClass(classId);

/** The counts of a class that isn't `ready` may leave work out. */
export const readWorkLoad = (classId: ClassId): WorkLoad =>
  inDemoMode() ? 'ready' : isTurnedOn(classId) ? 'reading' : (loads.get(classId) ?? 'reading');

/** Whether one kind of read has ever answered for the class. */
const hasCome = (reads: unknown, classId: ClassId): boolean => Boolean(fieldsOf(fieldsOf(reads)[classId])['at']);

/** Reads all four parts: the work, the questions, which grades are returned, and the quiz answers. Offline a read can be
 * skipped without an error, so what tells is what has come. */
async function readParts(classId: ClassId): Promise<WorkLoad> {
  await refreshStudentWork(classId);
  // It also says whether the class takes work, and which pieces may be quizzes. Without a student page nothing is read.
  if (!hasCome(_workRead, classId) && getReturnSettings(classId).student_page) return 'failed';
  if (!GraderWork.workOnInClass(classId)) return 'off';
  const [hasQuizzes] = await Promise.all<unknown>([
    readQuizAnswers(classId),
    refreshCourseFeedback(classId, {}),
    _gradeReturnsLoaded(classId) || _refreshGradeReturnsSoon(classId),
  ]);
  if (!hasCome(_fbRead, classId) || !_gradeReturnsLoaded(classId)) return 'failed';
  return hasQuizzes === true ? 'ready' : 'partial';
}

/** When a class's quiz answers were last read all at once, which GraderQuiz's own pace doesn't count. */
const quizzesReadAt = new Map<ClassId, number>();
/** How often GraderQuiz reads a quiz again (shared/grader-quiz.ts). */
const QUIZ_EVERY_MS = 120_000;

/** Asks for later quiz answers, for a page left open: once all the work has come, and at GraderQuiz's pace, however often
 * it is called. Sent work needs no asking, as it is read again with the class. */
export function lookForQuizAnswers(classId: ClassId): void {
  if (readWorkLoad(classId) !== 'ready') return;
  if (Date.now() - (quizzesReadAt.get(classId) ?? 0) >= QUIZ_EVERY_MS) GraderQuiz.load(classId, noteChoice);
}

async function look(classId: ClassId): Promise<void> {
  if (readWorkLoad(classId) === 'ready') {
    // Later answers, and a quiz added on another device.
    GraderQuiz.load(classId, noteChoice);
    await Promise.all([refreshStudentWork(classId), refreshCourseFeedback(classId, {})]);
  } else {
    loads.set(classId, 'reading');
    noteChoice();
    loads.set(classId, await readParts(classId));
    quizzesReadAt.set(classId, Date.now());
  }
  noteChoice();
}

const looks = new Map<ClassId, Promise<void>>();

/** Asks the server for everything the counts are made of. Once it has all come, a later failure leaves the last counts.
 * Not while the page is locked: nothing is asked for then. One look at a time: a second waits, and looks again only if
 * the first didn't bring it all, as when the internet came back meanwhile. */
export async function lookForWork(classId: ClassId): Promise<void> {
  const running = looks.get(classId);
  if (running) {
    await running;
    if (readWorkLoad(classId) !== 'ready') await lookForWork(classId);
    return;
  }
  const own = look(classId).finally(() => looks.delete(classId));
  looks.set(classId, own);
  await own;
}

// Send Work can be turned on elsewhere, or in Class Settings.
onChange(({ data }) => {
  if (!data || isLocked()) return;
  for (const classId of loads.keys())
    if (isTurnedOn(classId))
      lookForWork(classId).catch(() => {
        loads.set(classId, 'failed');
        noteChoice();
      });
});

/** Whether the server can be asked at all. When it can again, look again: until then a look says `failed`. */
export const canLook = (): boolean => !isOffline() && !isSupabaseDegraded();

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

/** One assessment's work to grade: whoever sent theirs first comes first, a student with none of their own goes by their
 * group's, and a tie keeps the class list's order. `since` is when the first of it was sent: NaN when none of those
 * waiting sent any themselves. */
function stackOf(classId: ClassId, assessmentId: AssessmentId, classList: readonly string[]) {
  const waiting = (GraderWork.workCounts(classId, assessmentId, [...classList]).ids['tograde'] ?? []).map(id => {
    const own = fieldsOf(getStudentSubmission(classId, id, assessmentId));
    const sent = own['sent_at'] || own['created_at'];
    return { id, sent, at: timeOf(sent || GraderWork.workCounts(classId, assessmentId, [id]).oldest) };
  });
  const own = waiting.filter(({ sent }) => sent).map(({ at }) => at);
  return {
    since: own.length ? Math.min(...own) : NaN,
    title: textOf(fieldsOf(pieceOf(classId, assessmentId))['title']) || 'Untitled',
    assessmentId,
    studentIds: waiting.sort((a, b) => a.at - b.at || 0).map(({ id }) => toStudentId(id)),
  };
}

/** The newest stack of work, as the Inbox orders them (Colin, Nov 25 2026): by how long its oldest work has waited, then
 * by title. A stack with no time ties with any other, as it does there (teacher/dash-inbox-quiz.ts, `order`). With three
 * or more that is no one order, there or here: this is its rule as written. */
function startOf(classId: ClassId, pieces: readonly { readonly aid: string; readonly tograde: number }[]) {
  const classList = listOf(getStudents(classId)).map(student => textOf(fieldsOf(student)['id']));
  const [first] = pieces
    .filter(({ aid, tograde }) => tograde && !GraderQuiz.work(classId, aid))
    .map(({ aid }) => stackOf(classId, toAssessmentId(aid), classList))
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
    questions: getQuestionsWaiting(classId).length,
    returnedThisWeek: GraderWork.returnedThisWeek(classId),
    oldestDays: daysSince(classId, counts.oldest),
    start: startOf(classId, counts.pieces),
  };
});
