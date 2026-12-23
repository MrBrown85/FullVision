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
import { dataVersion, noteChoice } from './changes.ts';
import { fieldsOf, listOf } from './check.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import {
  _isUuid,
  _qtHeld,
  _quizHeld,
  _quizOnServer,
  _quizProbe,
  _safeLSSet,
  _safeParseLS,
  getAssessments,
  getAssessmentStudentWork,
  AppBadgeTeacher,
  GraderQuiz,
  isClassLoaded,
  loadQuiz,
  loadQuizTries,
  probeQuizzes,
} from './layer.ts';
import { pieceOf } from './piece.ts';

/** here: `readQuiz` has them.
    failed: they could not be read. What was read before still stands. The only one that means "try again".
    off: this class has no quizzes, with its Student Page off or on a server that keeps none.
    not loaded: the class isn't open yet, so nothing is known of its assessments.
    not in class: no such assessment there.
    draft: not assigned yet, so nobody has answered.
    unsent: the assessment is on this device only so far, and so is any quiz it has.
    no quiz: the server says it has none. */
type QuizAnswersCame = 'here' | 'failed' | 'off' | 'not loaded' | 'not in class' | 'draft' | 'unsent' | 'no quiz';

const AT_ONCE = 3;
const QUIZ_EVERY = 2 * 60_000;
/** A piece with no quiz may be given one on another device: the newest few are asked about again, now and then. */
const OTHERS_EVERY = 3 * 60_000;
const OTHERS_AT_ONCE = 5;

const keyOf = (classId: ClassId, id: AssessmentId): string => `${classId}|${id}`;

/* ── Taking turns ─────────────────────────────────────────────── */

const asked = new Map<string, Promise<QuizAnswersCame>>();
const line: { readonly key: string; readonly start: () => void }[] = [];
let running = 0;

async function inTurn<T>(key: string, isFirst: boolean, work: () => Promise<T>): Promise<T> {
  if (running < AT_ONCE) running += 1;
  else await new Promise<void>(start => line[isFirst ? 'unshift' : 'push']({ key, start }));
  try {
    return await work();
  } finally {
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
  const coming = inTurn(key, isFirst, () => load(classId, id)).finally(() => asked.delete(key));
  asked.set(key, coming);
  return coming;
}

/* ── One quiz ─────────────────────────────────────────────────── */

function whyNot(classId: ClassId, id: AssessmentId): QuizAnswersCame | null {
  if (!isClassLoaded(classId)) return 'not loaded';
  if (!pieceOf(classId, id))
    return listOf(getAssessments(classId)).some(each => fieldsOf(each)['id'] === id) ? 'draft' : 'not in class';
  return _quizOnServer(classId) && !_isUuid(id) ? 'unsent' : null;
}

/** Null when the class can have quizzes. */
async function whyNoQuizzes(classId: ClassId): Promise<'off' | 'failed' | null> {
  if (await probeQuizzes(classId)) return null;
  return _quizOnServer(classId) && _quizProbe[classId]?.state === 'failed' ? 'failed' : 'off';
}

type HeldQuiz = (typeof _quizHeld)[string] | undefined;

/** The assessment keeps the dropped points it was just given, since its saved scores are out of that total now. */
function hold(id: AssessmentId, quiz: HeldQuiz): void {
  if (quiz) _quizHeld[id] = quiz;
  else delete _quizHeld[id];
}

/** Asks for a quiz's answers. Its questions came first and wait for them: until then every read has the questions and the
    answers it had, never new ones of one with old ones of the other. */
async function loadAnswers(classId: ClassId, id: AssessmentId, before: HeldQuiz): Promise<boolean> {
  const questions = _quizHeld[id];
  hold(id, before);
  const quizAnswers: Record<string, unknown> = _qtHeld;
  const had = quizAnswers[id];
  let isHere = false;
  const settle = (answers: unknown) => {
    delete quizAnswers[id];
    if (answers) quizAnswers[id] = answers;
  };
  // loadQuizTries keeps them as they land, then asks for one thing more, so waiting for it would be too late.
  Object.defineProperty(quizAnswers, id, {
    configurable: true,
    enumerable: true,
    get: () => had,
    set: (answers: unknown) => {
      isHere = true;
      settle(answers);
      hold(id, questions);
      noteChoice(); // the data layer doesn't say that they came
    },
  });
  await loadQuizTries(classId, id);
  if (!isHere) settle(had);
  return isHere;
}

async function load(classId: ClassId, id: AssessmentId): Promise<QuizAnswersCame> {
  const why = whyNot(classId, id) ?? (await whyNoQuizzes(classId));
  if (why) return why;
  if (!_quizOnServer(classId)) return 'here'; // Demo Mode keeps them on this device
  const [before, version] = [_quizHeld[id], dataVersion()];
  const found = await loadQuiz(classId, id);
  if (!found) return 'failed';
  noteSeen(classId, id, Boolean(found.quiz));
  if (!found.quiz) {
    if (before?.quiz) noteChoice();
    return whyNot(classId, id) ?? 'no quiz';
  }
  const answers = loadAnswers(classId, id, before);
  if (dataVersion() !== version) noteChoice(); // a read may have had the new questions before they were put by
  if (!(await answers)) return 'failed';
  readAt.set(keyOf(classId, id), Date.now());
  AppBadgeTeacher.soon(); // the count on the app's icon has these in it
  return whyNot(classId, id) ?? 'here'; // it may have been taken away meanwhile
}

/** Asks for a quiz's answers afresh, ahead of any asked for only to be counted. */
export const loadQuizAnswers = (classId: ClassId, assessmentId: AssessmentId): Promise<QuizAnswersCame> =>
  ask(classId, assessmentId, true);

/* ── Every quiz of a class ────────────────────────────────────── */

const readAt = new Map<string, number>(); // when this page last read each quiz
const othersAt = new Map<ClassId, number>(); // when it last asked about pieces with none

/** Which pieces have a quiz, as this device last heard: 1 or 0, and when. Shared with today's app (GraderQuiz). */
const seenKey = (classId: ClassId): string => `fv-quiz-seen-${classId}`;
const readSeen = (classId: ClassId) => fieldsOf(_safeParseLS(seenKey(classId), null));

function noteSeen(classId: ClassId, id: AssessmentId, isQuiz: boolean): void {
  _safeLSSet(seenKey(classId), JSON.stringify({ ...readSeen(classId), [id]: [isQuiz ? 1 : 0, Date.now()] }));
}

const takesNoWork = (classId: ClassId, id: AssessmentId): boolean =>
  fieldsOf(getAssessmentStudentWork(classId, id))['students_send'] === 'nothing';

/** The pieces to ask about now, newest first. One that students send work to never has a quiz, nor has a DIBELS one. */
function due(classId: ClassId): AssessmentId[] {
  const now = Date.now();
  const seen = readSeen(classId);
  const pieces = readAssessments(classId)
    .filter(({ id, scoring }) => _isUuid(id) && scoring !== 'dibels' && takesNoWork(classId, id))
    .sort((a, b) => b.assigned.localeCompare(a.assigned))
    .map(({ id }) => ({ id, isQuiz: listOf(seen[id])[0] !== 0, seenAt: Number(listOf(seen[id])[1]) }));
  const quizzes = pieces.filter(
    ({ id, isQuiz }) => isQuiz && now - (readAt.get(keyOf(classId, id)) ?? 0) >= QUIZ_EVERY,
  );
  const isOthersTurn = now - (othersAt.get(classId) ?? 0) >= OTHERS_EVERY;
  const others = pieces
    .filter(({ isQuiz, seenAt }) => isOthersTurn && !isQuiz && now - seenAt >= OTHERS_EVERY)
    .slice(0, OTHERS_AT_ONCE);
  if (others.length > 0) othersAt.set(classId, now);
  return [...quizzes, ...others].map(({ id }) => id);
}

/** Asks for the answers to every quiz of an open class, for a page that counts them. They land one by one, and `onChange`
    says so. False when any could not be read, so a count is not the whole of it. May be asked often: each quiz is read
    at most every two minutes. */
export async function loadEveryQuiz(classId: ClassId): Promise<boolean> {
  if (!GraderQuiz.on()) return true;
  const why = await whyNoQuizzes(classId);
  if (why) return why === 'off';
  const came = await Promise.all(due(classId).map(id => ask(classId, id, false)));
  return !came.includes('failed');
}
