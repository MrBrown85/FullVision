// A class's quiz answers, read at once for a count. A piece this device has marked "no quiz" may have been given one on
// another device, so the newest few are asked again, as GraderQuiz does in its slow round (shared/grader-quiz.ts).
// TEMPORARY until 2027-03-31: the Quizzes branch deletes this file and has data-api/work.ts call its loadEveryQuiz
// (data-api/quizLoads.ts), which answers the same: false when any of them didn't come.
import type { AssessmentId, ClassId } from './ids.ts';
import type { Assessment } from './assessments.ts';
import { readAssessments } from './assessments.ts';
import './layer.ts';
import { _safeLSSet, _safeParseLS } from '../shared/data-local-copies.ts';
import { getQuizTries, loadQuizTries } from '../shared/data-quiz-tries.ts';
import { _quizOnServer, _quizProbe, loadQuiz, probeQuizzes } from '../shared/data-quizzes.ts';
import { getAssessmentStudentWork } from '../shared/data-student-work.ts';
import { _isUuid } from '../shared/data-utilities.ts';
import { GraderQuiz } from '../shared/grader-quiz.ts';
import { fieldsOf, listOf } from './check.ts';

/** How many are asked for at once, as GraderQuiz does. */
const AT_ONCE = 3;
/** Its slow round: how many "no quiz" pieces, and how old the answer must be. */
const ASKED_AGAIN = 5;
const OLD_MS = 180_000;
/** How often it reads a quiz again. */
export const QUIZ_EVERY_MS = 120_000;
/** How many pieces never asked about are asked about in a class, and how often, as GraderQuiz does. */
const NEW_A_MINUTE = 20;
export const NEW_EVERY_MS = 60_000;

/** Which pieces have a quiz, as GraderQuiz keeps it on the device: 1 or 0, and when it was asked. */
const seenKey = (classId: ClassId): string => `fv-quiz-seen-${classId}`;
const readKept = (classId: ClassId) => fieldsOf(_safeParseLS(seenKey(classId), null));
type Seen = readonly [isQuiz: 0 | 1, at: number];
/** The same, for this visit: a device with no room left keeps none of it. */
const answers = new Map<ClassId, Readonly<Record<AssessmentId, Seen>>>();

/** Whichever answer is newer. */
function readSeen(classId: ClassId): Readonly<Record<string, unknown>> {
  const kept = readKept(classId);
  const own = Object.entries(answers.get(classId) ?? {});
  return { ...kept, ...Object.fromEntries(own.filter(([id, [, at]]) => !(Number(listOf(kept[id])[1]) > at))) };
}
function setSeen(classId: ClassId, id: AssessmentId, isQuiz: 0 | 1): void {
  answers.set(classId, { ...answers.get(classId), [id]: [isQuiz, Date.now()] });
  _safeLSSet(seenKey(classId), JSON.stringify(readSeen(classId)));
}

const byNewest = (a: Assessment, b: Assessment): number => b.assigned.localeCompare(a.assigned);

/** Pieces that could have a quiz. One that students send work to never does. */
const possible = (classId: ClassId) =>
  readAssessments(classId).filter(
    ({ id }) => _isUuid(id) && fieldsOf(getAssessmentStudentWork(classId, id))['students_send'] === 'nothing',
  );
const canAsk = (classId: ClassId): boolean => Boolean(GraderQuiz.on() && _quizOnServer(classId));
const isWithout = (classId: ClassId): boolean => _quizProbe[classId]?.state === 'missing';

/** Whether any piece isn't known to have no quiz, on a server that may keep them. */
export function mayHaveQuiz(classId: ClassId): boolean {
  const seen = readSeen(classId);
  return canAsk(classId) && !isWithout(classId) && possible(classId).some(({ id }) => listOf(seen[id])[0] !== 0);
}

/** When each piece never asked about on this device was asked about, in the last minute: no more than `NEW_A_MINUTE`,
 * whatever asks. */
const asks = new Map<ClassId, number[]>();
const canStill = (classId: ClassId): number => {
  const recent = (asks.get(classId) ?? []).filter(at => Date.now() - at < NEW_EVERY_MS);
  asks.set(classId, recent);
  return NEW_A_MINUTE - recent.length;
};
/** Pieces whose answers were asked for and didn't come. They wait for the whole class to be read again. */
const lost = new Map<ClassId, Set<AssessmentId>>();

/** Pieces never asked about on this device, newest first. */
function unasked(classId: ClassId): AssessmentId[] {
  const seen = readSeen(classId);
  return possible(classId)
    .filter(({ id }) => !(id in seen) && !getQuizTries(classId, id) && !lost.get(classId)?.has(id))
    .sort(byNewest)
    .map(({ id }) => id);
}

/** Whether some are still to be asked about: until then nobody can say no quiz answer waits. */
export const hasQuizzesLeft = (classId: ClassId): boolean =>
  canAsk(classId) && _quizProbe[classId]?.state === 'ok' && unasked(classId).length > 0;

/** Those asked about already on this device whose answers this page doesn't hold. */
function unread(classId: ClassId): AssessmentId[] {
  const seen = readSeen(classId);
  const pieces = possible(classId).filter(({ id }) => id in seen && !getQuizTries(classId, id));
  const hasNone = ({ id }: { readonly id: AssessmentId }) => listOf(seen[id])[0] === 0;
  const again = pieces
    .filter(piece => hasNone(piece) && Date.now() - Number(listOf(seen[piece.id])[1]) >= OLD_MS)
    .sort(byNewest)
    .slice(0, ASKED_AGAIN);
  return [...pieces.filter(piece => !hasNone(piece)), ...again].map(({ id }) => id);
}

async function readOne(classId: ClassId, id: AssessmentId): Promise<boolean> {
  if (!(id in readSeen(classId))) asks.set(classId, [...(asks.get(classId) ?? []), Date.now()]);
  const found = await loadQuiz(classId, id);
  if (!found) return false;
  setSeen(classId, id, found.quiz ? 1 : 0);
  return !found.quiz || Boolean(await loadQuizTries(classId, id));
}

/** False when any of them didn't come. The rest are read all the same. */
async function readEach(classId: ClassId, ids: readonly AssessmentId[]): Promise<boolean> {
  const left = [...ids];
  let isWhole = true;
  const readRest = async () => {
    for (let id = left.shift(); id; id = left.shift())
      if (!(await readOne(classId, id))) {
        isWhole = false;
        lost.set(classId, new Set(lost.get(classId)).add(id));
      }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, readRest));
  return isWhole;
}

/** One round at a time in a class, so that two never ask about the same piece. */
const rounds = new Map<ClassId, Promise<boolean>>();
function inTurn(classId: ClassId, read: () => Promise<boolean>): Promise<boolean> {
  const own = (rounds.get(classId) ?? Promise.resolve(true)).then(read, read);
  rounds.set(classId, own);
  return own;
}

/** Every answer known of, and as many pieces never asked about as may be now. False when any of them didn't come. */
export const readQuizAnswers = (classId: ClassId): Promise<boolean> =>
  inTurn(classId, async () => {
    if (!canAsk(classId)) return true;
    // A server with no quizzes has no answers to wait for.
    if (!(await probeQuizzes(classId))) return isWithout(classId);
    lost.delete(classId);
    return readEach(classId, [...unread(classId), ...unasked(classId).slice(0, canStill(classId))]);
  });

/** Asks about the next of those left. Null when it is too soon, or there are none. */
export async function readMoreQuizzes(classId: ClassId): Promise<boolean | null> {
  let hasAsked = false;
  const isWhole = await inTurn(classId, () => {
    const next = hasQuizzesLeft(classId) ? unasked(classId).slice(0, canStill(classId)) : [];
    hasAsked = next.length > 0;
    return readEach(classId, next);
  });
  return hasAsked ? isWhole : null;
}

/** Reads later answers, at GraderQuiz's pace however often it is called. GraderQuiz goes by what the device keeps, so
 * where that was refused it would ask about every piece again: there only the quizzes are read. */
export function readLaterAnswers(classId: ClassId, onRead: () => void): void {
  const kept = readKept(classId);
  const own = answers.get(classId) ?? {};
  if (Object.keys(own).every(id => id in kept)) return GraderQuiz.load(classId, onRead);
  for (const { id } of possible(classId)) {
    const [isQuiz, at] = own[id] ?? [0, 0];
    if (!isQuiz || Date.now() - at < QUIZ_EVERY_MS) continue;
    setSeen(classId, id, 1);
    GraderQuiz.read(classId, id, onRead);
  }
}
