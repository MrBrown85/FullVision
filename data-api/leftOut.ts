// Who an assessment is not for. The student's own page is told by the server (student_submit._left_out, migrations/
// 2026122402_left_out_students.sql); this is the same rule for the copy of it that View as Student draws.
import { fieldsOf, listOf } from './check.ts';
import { hasQuiz } from './grading.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toAssessmentId } from './ids.ts';
import './layer.ts';
import { getGradeReturn } from '../shared/data-draft-returned.ts';
import { getReturnedRubricCheckIds, getReturnedScores } from '../shared/data-returned-read.ts';
import { getAssignmentStatus } from '../shared/data-scoring.ts';
import { getQuizTries, loadQuizTries } from '../shared/data-quiz-tries.ts';
import { getRevisionRequest } from '../shared/data-revisions.ts';
import { getStudentSubmission } from '../shared/data-student-work.ts';

const isNamed = (piece: unknown, studentId: StudentId): boolean =>
  listOf(fieldsOf(piece)['excludedStudents']).includes(studentId);

/** A grade they have been given. One from before returns were dated has no row, only the grade. */
function isGiven(classId: ClassId, studentId: StudentId, id: AssessmentId): boolean {
  if (fieldsOf(getGradeReturn(classId, studentId, id))['returned_at']) return true;
  const given = listOf(fieldsOf(getReturnedScores(classId))[studentId]);
  return (
    given.some(entry => fieldsOf(entry)['assessmentId'] === id) ||
    listOf(getReturnedRubricCheckIds(classId, studentId, id)).length > 0
  );
}

function hasSentQuiz(classId: ClassId, studentId: StudentId, id: AssessmentId): boolean {
  const students = listOf(fieldsOf(getQuizTries(classId, id))['students']).map(fieldsOf);
  const own = students.find(each => each['enrollment_id'] === studentId);
  return listOf(own?.['tries']).some(each => Boolean(fieldsOf(each)['sent_at']));
}

function isAskedToRevise(classId: ClassId, studentId: StudentId, id: AssessmentId): boolean {
  const revision: unknown = getRevisionRequest(classId, studentId, id);
  return Boolean(revision) && fieldsOf(revision)['state'] !== 'cancelled';
}

function hasSentWork(classId: ClassId, studentId: StudentId, id: AssessmentId): boolean {
  const sent: unknown = getStudentSubmission(classId, studentId, id);
  return Boolean(sent) && fieldsOf(sent)['state'] !== 'sending';
}

/** Left out by Choose Students, with nothing of theirs on it: no grade given back, no Missing, no work or quiz handed in,
    and no revision asked for. */
export function isLeftOut(classId: ClassId, studentId: StudentId, piece: unknown): boolean {
  if (!isNamed(piece, studentId)) return false;
  const id = toAssessmentId(fieldsOf(piece)['id']);
  return !(
    getAssignmentStatus(classId, studentId, id) === 'NS' ||
    [isGiven, hasSentWork, isAskedToRevise, hasSentQuiz].some(has => has(classId, studentId, id))
  );
}

/** Reads the quiz tries `isLeftOut` asks about, which come only when they are asked for. */
export async function loadLeftOut(classId: ClassId, studentId: StudentId, pieces: readonly unknown[]): Promise<void> {
  const ids = pieces.filter(piece => isNamed(piece, studentId)).map(piece => toAssessmentId(fieldsOf(piece)['id']));
  await Promise.all(ids.filter(id => hasQuiz(classId, id)).map(id => loadQuizTries(classId, id)));
}
