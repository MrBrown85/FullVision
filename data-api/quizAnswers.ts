// Every quiz answer in a class, for a count that must leave none out. GraderQuiz.load asks a few pieces at a time, and
// doesn't say when it is done or that a read failed.
import type { AssessmentId, ClassId } from './ids.ts';
import { readAssessments } from './assessments.ts';
import {
  _isUuid,
  _quizOnServer,
  _quizProbe,
  _safeLSSet,
  _safeParseLS,
  getAssessmentStudentWork,
  getQuizTries,
  GraderQuiz,
  loadQuiz,
  loadQuizTries,
  probeQuizzes,
} from './layer.ts';
import { fieldsOf, listOf } from './check.ts';

/** How many are asked for at once, as GraderQuiz does. */
const AT_ONCE = 3;

/** Which pieces have a quiz, as GraderQuiz keeps it on the device: 1 or 0, and when it was asked. */
const seenKey = (classId: ClassId): string => `fv-quiz-seen-${classId}`;
const readSeen = (classId: ClassId) => fieldsOf(_safeParseLS(seenKey(classId), null));

/** Pieces that may have a quiz whose answers this page doesn't hold. One that students send work to never does. */
function unread(classId: ClassId): AssessmentId[] {
  const seen = readSeen(classId);
  return readAssessments(classId)
    .map(({ id }) => id)
    .filter(
      id =>
        _isUuid(id) &&
        listOf(seen[id])[0] !== 0 &&
        fieldsOf(getAssessmentStudentWork(classId, id))['students_send'] === 'nothing' &&
        !getQuizTries(classId, id),
    );
}

/** False when any of them didn't come. */
export async function readQuizAnswers(classId: ClassId): Promise<boolean> {
  if (!GraderQuiz.on() || !_quizOnServer(classId)) return true;
  // A server with no quizzes has no answers to wait for.
  if (!(await probeQuizzes(classId))) return _quizProbe[classId]?.state === 'missing';
  const left = unread(classId);
  const readRest = async (): Promise<boolean> => {
    const id = left.shift();
    if (!id) return true;
    const found = await loadQuiz(classId, id);
    if (!found) return false;
    _safeLSSet(seenKey(classId), JSON.stringify({ ...readSeen(classId), [id]: [found.quiz ? 1 : 0, Date.now()] }));
    if (found.quiz && !(await loadQuizTries(classId, id))) return false;
    return readRest();
  };
  const all = await Promise.all(Array.from({ length: AT_ONCE }, readRest));
  return all.every(Boolean);
}
