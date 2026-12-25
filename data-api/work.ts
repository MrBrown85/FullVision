// A class's To Grade, for the Dashboard: the counts, how long the oldest work has waited, and where grading starts. The
// rules are shared/grader.ts's (GraderWork), so the number is the same here as on every other screen.
import { kept, noteChoice, onChange } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toAssessmentId, toStudentId } from './ids.ts';
import './layer.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import { _LOAD_RETRY_DELAYS_MS } from '../shared/data-class-loading.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { getReturnSettings } from '../shared/data-draft-returned.ts';
import { _fbRead, refreshCourseFeedback } from '../shared/data-feedback-live.ts';
import { getQuestionsWaiting } from '../shared/data-reflect.ts';
import { getStudents } from '../shared/data-roster.ts';
import { _gradeReturnsStale } from '../shared/data-returned-read.ts';
import { _gradeReturnsLoaded, _refreshGradeReturnsSoon } from '../shared/data-server-rows.ts';
import { _workRead, getStudentSubmission, refreshStudentWork } from '../shared/data-student-work.ts';
import { isSupabaseDegraded } from '../shared/data-sync-status.ts';
import { courseDayOf, courseToday } from '../shared/data.ts';
import { GraderQuiz } from '../shared/grader-quiz.ts';
import { GraderWork } from '../shared/grader.ts';
import {
  QUIZ_EVERY_MS,
  hasQuizzesLeft,
  mayHaveQuiz,
  readLaterAnswers,
  readMoreQuizzes,
  readQuizAnswers,
} from './quizAnswers.ts';
import { pieceOf } from './piece.ts';
import { isLocked, openClassId } from './open.ts';
import { isOffline } from './saving.ts';
import { everyone } from './students.ts';

/** Whether what a class's counts are made of has come from the server: `partial` when only some quiz answers didn't,
 * `more` when some pieces are still to be asked about, `off` when all has for a class that takes no work, whose quizzes
 * still count. The work is never kept on the device, so offline there may be none. */
export type WorkLoad = 'off' | 'reading' | 'failed' | 'partial' | 'more' | 'ready';

const loads = new Map<ClassId, WorkLoad>();
const hasPage = (classId: ClassId): boolean => Boolean(getReturnSettings(classId).student_page);
/** Took no work when it was looked at, and whether it had a Student Page: without one nothing was read. */
const tookNone = new Map<ClassId, boolean>();
const isTurnedOn = (classId: ClassId): boolean =>
  tookNone.has(classId) && (GraderWork.workOnInClass(classId) || (!tookNone.get(classId) && hasPage(classId)));
/** Took no work, and its quiz answers didn't all come. Until they have, it says so. */
const owed = new Set<ClassId>();

/** All that has been asked for has come. */
const isWhole = (load: WorkLoad | undefined): boolean => load === 'ready' || load === 'off';

/** The counts of a class that isn't `ready` may leave work out. */
export function readWorkLoad(classId: ClassId): WorkLoad {
  if (inDemoMode()) return 'ready';
  const load = isTurnedOn(classId) ? 'reading' : (loads.get(classId) ?? 'reading');
  return isWhole(load) && hasQuizzesLeft(classId) ? 'more' : load;
}
const hasAll = (classId: ClassId): boolean => inDemoMode() || (isWhole(loads.get(classId)) && !isTurnedOn(classId));

/** Whether one kind of read has ever answered for the class. */
const hasCome = (reads: unknown, classId: ClassId): boolean => Boolean(fieldsOf(fieldsOf(reads)[classId])['at']);

/** Which grades are returned, for the scores the class has now. New scores put the old answer away until theirs comes, and
 * the class can be read again at any moment of a look: then it is asked for again. Not once the server refuses. */
async function returnsOf(classId: ClassId): Promise<void> {
  for (let tries = 0; tries < 3 && !_gradeReturnsLoaded(classId); tries += 1) {
    await _refreshGradeReturnsSoon(classId);
    if (fieldsOf(_gradeReturnsStale)[classId]) return;
  }
}

/** Reads all four parts: the work, the questions, which grades are returned, and the quiz answers. Offline a read can be
 * skipped without an error, so what tells is what has come. */
async function readParts(classId: ClassId): Promise<WorkLoad> {
  await refreshStudentWork(classId);
  // It also says whether the class takes work, and which pieces may be quizzes. Without a student page nothing is read.
  if (!hasCome(_workRead, classId) && hasPage(classId)) return 'failed';
  if (!hasPage(classId)) return 'off';
  const takesWork = GraderWork.workOnInClass(classId);
  const [hasQuizzes] = await Promise.all<unknown>([
    readQuizAnswers(classId),
    refreshCourseFeedback(classId, {}),
    returnsOf(classId),
  ]);
  await returnsOf(classId);
  if ((takesWork && !hasCome(_fbRead, classId)) || !_gradeReturnsLoaded(classId)) return 'failed';
  if (hasQuizzes === true) return takesWork ? 'ready' : 'off';
  return withoutSome(classId);
}

/** Some quiz answers didn't come. With Send Work off and none known to wait, there is no count to show without them. */
const withoutSome = (classId: ClassId): WorkLoad =>
  GraderWork.workOnInClass(classId) || countWork(classId).tograde ? 'partial' : 'failed';

/** What the class says once a round of reading has ended. */
function settle(classId: ClassId, load: WorkLoad): void {
  loads.set(classId, load);
  quizzesReadAt.set(classId, Date.now());
  const takesNone = !GraderWork.workOnInClass(classId);
  if (takesNone) tookNone.set(classId, hasPage(classId));
  if (takesNone && (load === 'failed' || load === 'partial') && mayHaveQuiz(classId)) owed.add(classId);
  else owed.delete(classId);
  if (load === 'failed') askLater(classId);
  else forgetRetry(classId);
}

/** The look to come at work that didn't load, and how many of these have been refused. */
const retries = new Map<ClassId, { count: number; timer: ReturnType<typeof setTimeout> | null }>();

function forgetRetry(classId: ClassId): void {
  clearTimeout(retries.get(classId)?.timer ?? undefined);
  retries.delete(classId);
}

/** Looks again by itself, at the pace a class that didn't load is asked for: after 15 seconds, 30, a minute, then every
 * two. Nothing else tells when a server that refuses this one read, and answers the rest, gives it again. */
function askLater(classId: ClassId): void {
  const retry = retries.get(classId) ?? { count: 0, timer: null };
  if (retry.timer !== null) return;
  const delay = _LOAD_RETRY_DELAYS_MS[Math.min(retry.count, _LOAD_RETRY_DELAYS_MS.length - 1)];
  retry.timer = setTimeout(() => {
    retry.timer = null;
    // Another class is open: this one is looked at when it is opened again.
    if (openClassId() !== classId) return forgetRetry(classId);
    if (!canLook() || isLocked() || looks.has(classId)) return askLater(classId);
    retry.count += 1;
    lookOnce(classId, true).catch(() => askLater(classId));
  }, delay);
  retries.set(classId, retry);
}

/** When a class's quiz answers were last read all at once, which GraderQuiz's own pace doesn't count. */
const quizzesReadAt = new Map<ClassId, number>();

/** Whether pieces are still to be asked about, in a class whose work has come. */
export const hasMoreToAsk = (classId: ClassId): boolean =>
  !inDemoMode() &&
  (loads.get(classId) ?? 'reading') !== 'reading' &&
  hasCome(_workRead, classId) &&
  hasQuizzesLeft(classId);

/** Asks about the next pieces. A look at the whole class that began meanwhile says what came of it. */
async function askMore(classId: ClassId): Promise<void> {
  const hasThem = await readMoreQuizzes(classId);
  const load = loads.get(classId) ?? 'reading';
  if (hasThem === null || load === 'reading') return;
  // More than quizzes didn't come.
  const isLost = load === 'failed' && (GraderWork.workOnInClass(classId) || !_gradeReturnsLoaded(classId));
  settle(classId, (hasThem && isWhole(load)) || isLost ? load : withoutSome(classId));
  noteChoice();
}

/** Asks for later quiz answers, for a page left open: once all the work has come, and at GraderQuiz's pace, however often
 * it is called. Sent work needs no asking, as it is read again with the class. */
export async function lookForQuizAnswers(classId: ClassId): Promise<void> {
  if (hasMoreToAsk(classId)) return askMore(classId);
  if (!hasAll(classId)) return;
  if (Date.now() - (quizzesReadAt.get(classId) ?? 0) >= QUIZ_EVERY_MS) readLaterAnswers(classId, noteChoice);
}

/** `isQuiet`: nobody asked for it, so the page goes on saying that the work didn't load, with Try Again, until it has. */
async function look(classId: ClassId, isQuiet: boolean): Promise<void> {
  if (hasAll(classId)) {
    // Later answers, and a quiz added on another device. GraderQuiz has its own count of the pieces it asks about.
    const isMore = hasMoreToAsk(classId);
    if (!isMore) readLaterAnswers(classId, noteChoice);
    await Promise.all([isMore && askMore(classId), refreshStudentWork(classId), refreshCourseFeedback(classId, {})]);
  } else {
    if (!isQuiet) sayReading(classId);
    tookNone.delete(classId);
    settle(classId, await readParts(classId));
  }
  noteChoice();
}

function sayReading(classId: ClassId): void {
  loads.set(classId, 'reading');
  noteChoice();
}

const looks = new Map<ClassId, Promise<void>>();

function lookOnce(classId: ClassId, isQuiet: boolean): Promise<void> {
  const own = look(classId, isQuiet).finally(() => looks.delete(classId));
  looks.set(classId, own);
  return own;
}

/** Asks the server for everything the counts are made of. Once it has all come, a later failure leaves the last counts.
 * Not while the page is locked: nothing is asked for then. One look at a time: a second waits, and looks again only if
 * the first didn't bring it all, as when the internet came back meanwhile. */
export async function lookForWork(classId: ClassId): Promise<void> {
  const running = looks.get(classId);
  if (running) {
    if (loads.get(classId) === 'failed') sayReading(classId); // the one running is quiet, and this was asked for
    await running;
    if (!hasAll(classId)) await lookForWork(classId);
    return;
  }
  await lookOnce(classId, false);
}

/** Asks for work sent since what is here: the data layer lets one through every 30 seconds. What has not come at all is
 * `lookForWork`'s. */
export async function lookForNewWork(classId: ClassId): Promise<void> {
  const load = loads.get(classId);
  if (load && load !== 'reading' && load !== 'failed') await refreshStudentWork(classId);
}

// Send Work and the Student Page can be turned on elsewhere, or in Class Settings.
onChange(({ data }) => {
  if (!data || isLocked()) return;
  for (const classId of loads.keys())
    if (isTurnedOn(classId))
      lookForWork(classId).catch(() => {
        loads.set(classId, 'failed');
        askLater(classId);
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
export function stackOf(classId: ClassId, assessmentId: AssessmentId, classList: readonly string[]) {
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

/** With Send Work off only its quizzes are to grade, and every grade not returned still counts. */
function countWork(classId: ClassId) {
  const ids = everyone(classId).map(({ id }) => id);
  const all = GraderWork.classWorkCounts(classId, ids);
  if (GraderWork.workOnInClass(classId)) return all;
  const quizzes = listOf(getAssessments(classId))
    .map(piece => textOf(fieldsOf(piece)['id']))
    .filter(id => GraderQuiz.work(classId, id));
  return { ...GraderWork.classWorkCounts(classId, ids, quizzes), toreturn: all.toreturn };
}

/** Null with nothing to say: the Student Page is off, or Send Work is and no quiz answer is known to wait. */
export const readWorkSummary = kept((classId: ClassId): WorkSummary | null => {
  if (!hasPage(classId)) return null;
  const takesWork = GraderWork.workOnInClass(classId);
  const counts = countWork(classId);
  if (!takesWork && !owed.has(classId) && (readWorkLoad(classId) === 'reading' || !counts.tograde)) return null;
  return {
    toGrade: counts.tograde,
    groups: counts.groups,
    revised: counts.revised,
    notReturned: counts.toreturn,
    questions: takesWork ? getQuestionsWaiting(classId).length : 0,
    returnedThisWeek: GraderWork.returnedThisWeek(classId),
    oldestDays: daysSince(classId, counts.oldest),
    start: startOf(classId, counts.pieces),
  };
});
