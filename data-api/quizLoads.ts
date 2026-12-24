// Asking the server for quizzes and their answers, which don't come with the class. Every page asks here, so no quiz is
// asked for twice at once, and no more than three are.
//
// It saves no mark, no status and nothing a student sees. What it can write, all of it shared/'s own, as today:
// - note_quiz_written, once for each quiz on each device, when this device holds a record of what Confirm wrote that
//   the server lacks. It adds the missing rows. The device's record is then the server's (shared/data-quiz-written.ts).
// - A quiz whose dropped points changed elsewhere puts the new figure on its assessment, saved on this device
//   (shared/quiz-piece.ts, keepDropped). That marks this device's whole list of assessments as what the server holds,
//   so an edit to one that the server refused, and was to be sent again, no longer looks unsent.
// - On this device, which pieces have a quiz (`fv-quiz-seen-`).
import { readAssessments } from './assessments.ts';
import { noteChoice } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import { readClassState } from './classes.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import './layer.ts';
import { AppBadgeTeacher } from '../shared/app-badge-teacher.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import { isClassLoaded } from '../shared/data-class-loading.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { _safeLSSet, _safeParseLS } from '../shared/data-local-copies.ts';
import { _qtHeld } from '../shared/data-quiz-tries.ts';
import { QuizWritten } from '../shared/data-quiz-written.ts';
import { _quizHeld, _quizOnServer, _quizProbe, getQuiz, probeQuizzes } from '../shared/data-quizzes.ts';
import { _callRpcWithAuthGuard } from '../shared/data-server-calls.ts';
import { getAssessmentStudentWork } from '../shared/data-student-work.ts';
import { isSupabaseDegraded } from '../shared/data-sync-status.ts';
import { _isUuid, _rpcObject } from '../shared/data-utilities.ts';
import { GraderQuiz } from '../shared/grader-quiz.ts';
import { QuizPiece } from '../shared/quiz-piece.ts';
import { pieceOf } from './piece.ts';

/** here: `readQuiz` has them.
    failed: they could not be read. What was read before still stands. The only one that means "try again".
    paused: cloud sync is paused, so nothing was asked. What was read before still stands.
    off: this class has no quizzes, with its Student Page off or on a server that keeps none.
    not loaded: the class isn't open yet, so nothing is known of its assessments.
    not in class: no such assessment there.
    draft: not assigned yet, so nobody has answered.
    unsent: the assessment is on this device only so far, and so is any quiz it has.
    no quiz: it has none. */
export type QuizAnswersCame =
  'here' | 'failed' | 'paused' | 'off' | 'not loaded' | 'not in class' | 'draft' | 'unsent' | 'no quiz';

/** The same for all of a class's quizzes. here: every one it has, which may be none. Any other: a count may leave some
    out, and this is why. For `not loaded`, `readClassState` (classes.ts) says the rest. not asked yet: some never were,
    and more of them may be in a minute, so ask again then. When some also failed, the answer is `failed`. */
type EveryQuizCame = 'here' | 'failed' | 'paused' | 'not loaded' | 'not asked yet';

const AT_ONCE = 3;
/** One with no answer by then has failed, and the next goes. */
const LONGEST = 30_000;
const QUIZ_EVERY = 2 * 60_000;
const FAILED_EVERY = 60_000;
/** A piece with no quiz may be given one on another device: the newest few are asked about again, now and then. */
const OTHERS_EVERY = 3 * 60_000;
const OTHERS_AT_ONCE = 5;
/** The most pieces of a class that this device knows nothing of to ask about in a minute, as today (GraderQuiz). */
const NEW_AT_MOST = 20;
const NEW_EVERY = 60_000;

const keyOf = (classId: ClassId, id: AssessmentId): string => `${classId}|${id}`;

/* ── Taking turns ─────────────────────────────────────────────── */

const asked = new Map<string, Promise<QuizAnswersCame>>();
const line: { readonly key: string; readonly start: () => void }[] = [];
const askedAt = new Map<string, number>(); // when this page last asked for each quiz, and was answered or not
const failed = new Set<string>(); // the last ask for it failed
let running = 0;

/** `isOver` says to `work` that nobody waits for it any more. */
async function inTurn<T>(key: string, isFirst: boolean, work: (isOver: () => boolean) => Promise<T>) {
  if (running < AT_ONCE) running += 1;
  else await new Promise<void>(start => line[isFirst ? 'unshift' : 'push']({ key, start }));
  let isOver = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLong = new Promise<'failed'>(resolve => {
    timer = setTimeout(() => {
      isOver = true;
      resolve('failed');
    }, LONGEST);
  });
  try {
    return await Promise.race([work(() => isOver), tooLong]);
  } finally {
    clearTimeout(timer);
    const next = line.shift(); // it takes this one's place
    if (next) next.start();
    else running -= 1;
  }
}

/** Asked for again while it is on its way, it is the same ask. So an older answer never lands on a newer one. */
function ask(classId: ClassId, id: AssessmentId, isFirst: boolean): Promise<QuizAnswersCame> {
  const key = keyOf(classId, id);
  const already = asked.get(key);
  if (already) {
    const place = isFirst ? line.findIndex(each => each.key === key) : -1;
    if (place > 0) line.unshift(...line.splice(place, 1));
    return already;
  }
  const coming = inTurn(key, isFirst, isOver => load(classId, id, isOver))
    .then(came => {
      if (came !== 'paused') askedAt.set(key, Date.now());
      if (came === 'failed') failed.add(key);
      else if (came !== 'paused') failed.delete(key);
      return came;
    })
    .finally(() => asked.delete(key));
  asked.set(key, coming);
  return coming;
}

/* ── One quiz ─────────────────────────────────────────────────── */

function whyNot(classId: ClassId, id: AssessmentId): QuizAnswersCame | null {
  if (!isClassLoaded(classId)) return 'not loaded';
  if (!pieceOf(classId, id))
    return listOf(getAssessments(classId)).some(each => fieldsOf(each)['id'] === id) ? 'draft' : 'not in class';
  return !inDemoMode() && !_isUuid(id) ? 'unsent' : null;
}

/** Null when the class can have quizzes. */
async function whyNoQuizzes(classId: ClassId): Promise<'off' | 'paused' | 'failed' | null> {
  const isHidden = () => ['missing', 'failed'].includes(textOf(_quizProbe[classId]?.state)); // `offersNewQuiz`
  const was = isHidden();
  const hasThem = await probeQuizzes(classId);
  if (isHidden() !== was) noteChoice(); // New Quiz comes or goes with it
  if (hasThem) return null;
  if (isSupabaseDegraded()) return 'paused';
  return _quizOnServer(classId) && _quizProbe[classId]?.state === 'failed' ? 'failed' : 'off';
}

/** What the server answers. Null when it doesn't. shared/'s own loadQuiz and loadQuizTries each put what comes where every
    page reads it, one before the other, so a page could read one quiz's questions with another reading's answers. */
async function fromServer(name: 'list_quiz' | 'list_quiz_tries', id: AssessmentId): Promise<Fields | null> {
  try {
    const quietly = { suppressSessionExpiredModal: true };
    const { data, error } = fieldsOf(await _callRpcWithAuthGuard(name, { p_assessment_id: id }, quietly));
    return error ? null : fieldsOf(_rpcObject(data));
  } catch {
    return null;
  }
}

const heldNow = (id: AssessmentId): string => JSON.stringify([_quizHeld[id], _qtHeld[id]]);
const savedAt = (quiz: unknown): string => textOf(fieldsOf(fieldsOf(quiz)['quiz'])['updated_at']);

function put(classId: ClassId, id: AssessmentId, quiz: Fields, answers: Fields): void {
  const quizzes: Record<string, unknown> = _quizHeld;
  const tries: Record<string, unknown> = _qtHeld;
  const had = _quizHeld[id];
  // One saved here since the server answered is the newer.
  if (!quiz['quiz'] || savedAt(had) <= savedAt(quiz)) quizzes[id] = quiz;
  tries[id] = answers;
  QuizPiece.keepDropped(classId, id, _quizHeld[id]);
  if (quiz['quiz'] || had?.quiz) noteChoice(); // the data layer doesn't say that they came
}

/** Its questions, its answers and its dropped points all change together, or none of them does. */
async function load(classId: ClassId, id: AssessmentId, isOver: () => boolean): Promise<QuizAnswersCame> {
  const why = whyNot(classId, id) ?? (await whyNoQuizzes(classId));
  if (why) return why;
  if (inDemoMode()) return getQuiz(classId, id)?.quiz ? 'here' : 'no quiz'; // it keeps them on this device
  const before = heldNow(id);
  const reply = (await fromServer('list_quiz', id)) ?? {};
  const { quiz = null, questions, archived = [], passages = [] } = reply;
  if (!Array.isArray(questions)) return 'failed';
  // What Confirm wrote comes with the answers, as in loadQuizTries.
  const [answers] = quiz
    ? await Promise.all([fromServer('list_quiz_tries', id), QuizWritten.readRecord(classId, id, id)])
    : [{ students: [] }];
  if (isOver() || !Array.isArray(answers?.['students'])) return 'failed';
  const gone = whyNot(classId, id); // taken away meanwhile
  if (gone) return gone;
  if (heldNow(id) !== before) return load(classId, id, isOver); // changed here meanwhile, so this may be from before that
  noteSeen(classId, id, Boolean(quiz));
  // Whole: the form's next save deletes what is missing from it.
  put(classId, id, { ...reply, quiz, archived, passages }, { students: answers['students'] });
  if (quiz) AppBadgeTeacher.soon(); // the count on the app's icon has these in it
  return quiz ? 'here' : 'no quiz';
}

/** Asks for a quiz's answers afresh, ahead of any asked for only to be counted. */
export const loadQuizAnswers = (classId: ClassId, assessmentId: AssessmentId): Promise<QuizAnswersCame> =>
  ask(classId, assessmentId, true);

/* ── Every quiz of a class ────────────────────────────────────── */

const othersAt = new Map<ClassId, number>(); // when this page last asked about pieces with none

/** Which pieces have a quiz, as this device last heard: 1 or 0, and when. Shared with today's app (GraderQuiz). */
const seenKey = (classId: ClassId): string => `fv-quiz-seen-${classId}`;
const readSeen = (classId: ClassId) => fieldsOf(_safeParseLS(seenKey(classId), null));

function noteSeen(classId: ClassId, id: AssessmentId, isQuiz: boolean): void {
  // 'copy': with the device full, the sync dot says nothing. This is no work of the teacher's.
  const seen = { ...readSeen(classId), [id]: [isQuiz ? 1 : 0, Date.now()] };
  _safeLSSet(seenKey(classId), JSON.stringify(seen), 'copy');
}

const takesNoWork = (classId: ClassId, id: AssessmentId): boolean =>
  fieldsOf(getAssessmentStudentWork(classId, id))['students_send'] === 'nothing';

/** The pieces that may have a quiz, newest first. One that students send work to never does, nor does a DIBELS one. */
const mayHaveOne = (classId: ClassId): AssessmentId[] =>
  readAssessments(classId)
    .filter(({ id, scoring }) => _isUuid(id) && scoring !== 'dibels' && takesNoWork(classId, id))
    .sort((a, b) => b.assigned.localeCompare(a.assigned))
    .map(({ id }) => id);

const newAsks = new Map<ClassId, { readonly at: number; readonly count: number }>(); // this minute's, by class

/** As many of these new pieces as may be asked about now: those never asked before those that failed. */
function withinLimit(classId: ClassId, ids: readonly AssessmentId[]): AssessmentId[] {
  const last = newAsks.get(classId);
  const { at, count } = last && Date.now() - last.at < NEW_EVERY ? last : { at: Date.now(), count: 0 };
  const wasAsked = (id: AssessmentId) => Number(askedAt.has(keyOf(classId, id)));
  const some = [...ids].sort((a, b) => wasAsked(a) - wasAsked(b)).slice(0, NEW_AT_MOST - count);
  if (some.length > 0) newAsks.set(classId, { at, count: count + some.length });
  return some;
}

/** The pieces to ask about now: on a press, every one that failed, however lately. */
function due(classId: ClassId, isPressed: boolean): AssessmentId[] {
  const now = Date.now();
  const seen = readSeen(classId);
  const pieces = mayHaveOne(classId).map(id => {
    const [isQuiz, seenAt] = listOf(seen[id]);
    return { id, isQuiz: isQuiz !== 0, seenAt: Number(seenAt) };
  });
  const isDue = (key: string) => now - (askedAt.get(key) ?? 0) >= (failed.has(key) ? FAILED_EVERY : QUIZ_EVERY);
  const isAgain = (key: string) => isPressed && failed.has(key);
  const first = pieces.filter(({ id, isQuiz }) => isAgain(keyOf(classId, id)) || (isQuiz && isDue(keyOf(classId, id))));
  // One on its way is no new ask.
  const isNew = (id: AssessmentId, key: string) => !seen[id] && !isAgain(key) && !asked.has(key);
  const unknown = first.map(({ id }) => id).filter(id => isNew(id, keyOf(classId, id)));
  const allowed = withinLimit(classId, unknown);
  const isOthersTurn = now - (othersAt.get(classId) ?? 0) >= OTHERS_EVERY;
  const others = pieces
    .filter(each => isOthersTurn && !each.isQuiz && now - each.seenAt >= OTHERS_EVERY && !first.includes(each))
    .slice(0, OTHERS_AT_ONCE);
  if (others.length > 0) othersAt.set(classId, now);
  return [...first, ...others].map(({ id }) => id).filter(id => !unknown.includes(id) || allowed.includes(id));
}

/** Asks for the answers to every quiz of a class, for a page that counts them. They land one by one, and `onChange` says
    so. May be asked often: each quiz is asked for at most every two minutes, or every minute while it fails, and no more
    than twenty new pieces a minute. Until one that failed is read the answer is `failed`, asked again or not.
    `isPressed`, for Try Again and for coming back online: the ones that failed are asked for at once. */
export async function loadEveryQuiz(classId: ClassId, isPressed = false): Promise<EveryQuizCame> {
  if (!GraderQuiz.on()) return 'here';
  if (!isClassLoaded(classId)) return 'not loaded';
  const why = await inTurn('', false, () => whyNoQuizzes(classId));
  if (why === 'paused' || why === 'failed') return why;
  const came = why ? [] : await Promise.all(due(classId, isPressed).map(id => ask(classId, id, false)));
  if (came.includes('paused')) return 'paused';
  // With its load failed or still being checked, the class may have more than is here.
  if (!isClassLoaded(classId) || !['here', 'offline'].includes(readClassState(classId))) return 'not loaded';
  if (why) return 'here';
  const [pieces, seen] = [mayHaveOne(classId), readSeen(classId)];
  if (pieces.some(id => failed.has(keyOf(classId, id)))) return 'failed';
  return pieces.some(id => !seen[id] && !askedAt.has(keyOf(classId, id))) ? 'not asked yet' : 'here';
}
