// A class's quiz answers, read at once for a count. A piece this device has marked "no quiz" may have been given one on
// another device, so the newest few are asked again, as GraderQuiz does in its slow round (shared/grader-quiz.ts).
// TEMPORARY until 2027-03-31: the Quizzes branch deletes this file and has data-api/work.ts call its loadEveryQuiz
// (data-api/quizLoads.ts), which answers the same: false when any of them didn't come.
import type { AssessmentId, ClassId } from './ids.ts';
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

/** Which pieces have a quiz, as GraderQuiz keeps it on the device: 1 or 0, and when it was asked. */
const seenKey = (classId: ClassId): string => `fv-quiz-seen-${classId}`;
const readSeen = (classId: ClassId) => fieldsOf(_safeParseLS(seenKey(classId), null));

/** Pieces that may have a quiz whose answers this page doesn't hold. One that students send work to never does. */
function unread(classId: ClassId): AssessmentId[] {
  const seen = readSeen(classId);
  const pieces = readAssessments(classId).filter(
    ({ id }) =>
      _isUuid(id) &&
      fieldsOf(getAssessmentStudentWork(classId, id))['students_send'] === 'nothing' &&
      !getQuizTries(classId, id),
  );
  const hasNone = ({ id }: { readonly id: AssessmentId }) => listOf(seen[id])[0] === 0;
  const again = pieces
    .filter(piece => hasNone(piece) && Date.now() - Number(listOf(seen[piece.id])[1]) >= OLD_MS)
    .sort((a, b) => b.assigned.localeCompare(a.assigned))
    .slice(0, ASKED_AGAIN);
  return [...pieces.filter(piece => !hasNone(piece)), ...again].map(({ id }) => id);
}

async function readOne(classId: ClassId, id: AssessmentId): Promise<boolean> {
  const found = await loadQuiz(classId, id);
  if (!found) return false;
  _safeLSSet(seenKey(classId), JSON.stringify({ ...readSeen(classId), [id]: [found.quiz ? 1 : 0, Date.now()] }));
  return !found.quiz || Boolean(await loadQuizTries(classId, id));
}

/** False when any of them didn't come. The rest are read all the same. */
export async function readQuizAnswers(classId: ClassId): Promise<boolean> {
  if (!GraderQuiz.on() || !_quizOnServer(classId)) return true;
  // A server with no quizzes has no answers to wait for.
  if (!(await probeQuizzes(classId))) return _quizProbe[classId]?.state === 'missing';
  const left = unread(classId);
  let isWhole = true;
  const readRest = async () => {
    for (let id = left.shift(); id; id = left.shift()) if (!(await readOne(classId, id))) isWhole = false;
  };
  await Promise.all(Array.from({ length: AT_ONCE }, readRest));
  return isWhole;
}
