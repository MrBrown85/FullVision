// Assigning a Draft, so students see it and it takes grades, and turning assigned work back to a Draft.
// The rules are today's (teacher/assign-draft.ts).
import { may } from './access.ts';
import { kept } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { AssessmentId, ChangeId, ClassId } from './ids.ts';
import './layer.ts';
import { getAssessments, saveAssessments } from '../shared/data-assessments.ts';
import { getAssignmentStatuses } from '../shared/data-scoring.ts';
import { getScores } from '../shared/data-shape-upgrades.ts';
import { _workSentIn } from '../shared/data-student-work.ts';
import { courseToday } from '../shared/data.ts';
import { remember } from './undo.ts';

type Fields = Readonly<Record<string, unknown>>;
const assignedOn = (piece: Fields): string => textOf(piece['dateAssigned'] || piece['date']).slice(0, 10);

/** Whether any student has a score, a status or work in on it. While one does it can't go back to a Draft. */
export const hasStudentWork = kept((classId: ClassId, assessmentId: AssessmentId): boolean => {
  const isScored = Object.values(fieldsOf(getScores(classId))).some(rows =>
    listOf(rows).some(row => fieldsOf(row)['assessmentId'] === assessmentId),
  );
  const statuses = fieldsOf(getAssignmentStatuses(classId));
  return (
    isScored ||
    Object.keys(statuses).some(key => key.endsWith(`:${assessmentId}`) && statuses[key]) ||
    listOf(_workSentIn(classId, 'piece', assessmentId)).length > 0
  );
});

const change = (classId: ClassId, to: (piece: Fields) => Fields): void => {
  saveAssessments(classId, listOf(getAssessments(classId)).map(fieldsOf).map(to));
};

/** Assigns the Drafts among these. A Date Assigned already past moves to today, and one ahead is kept. The due date never
 * moves. Answers with how many, and the change that takes it back: one with work or a grade by then stays assigned. */
export function assignDrafts(
  classId: ClassId,
  ids: readonly AssessmentId[],
): { readonly count: number; readonly change: ChangeId | null } {
  const drafts = listOf(getAssessments(classId))
    .map(fieldsOf)
    .filter(piece => piece['isDraft'] && ids.some(id => id === piece['id']));
  if (!drafts.length || !may(classId, 'edit')) return { count: 0, change: null };
  const today = courseToday(classId);
  const was = new Map(drafts.map(piece => [piece['id'], assignedOn(piece)]));
  change(classId, piece => {
    const day = was.get(piece['id']);
    if (day === undefined) return piece;
    const { isDraft: _, ...assigned } = piece;
    return day < today ? { ...assigned, date: today, dateAssigned: today } : assigned;
  });
  const isBack = (id: unknown) => was.has(id) && !ids.some(each => each === id && hasStudentWork(classId, each));
  const undo = remember({
    classId,
    cell: null,
    isApart: true,
    stands: () => may(classId, 'edit') && ids.some(id => isBack(id)),
    takeBack: () => {
      change(classId, piece => {
        const day = was.get(piece['id']);
        return isBack(piece['id']) ? { ...piece, isDraft: true, date: day, dateAssigned: day } : piece;
      });
      return () => assignDrafts(classId, ids).count > 0;
    },
  });
  return { count: drafts.length, change: undo };
}

/** Turns it back to a Draft, so no student sees it. False, and nothing changed, once a student has anything on it. */
export function unassign(classId: ClassId, assessmentId: AssessmentId): boolean {
  if (!may(classId, 'edit') || hasStudentWork(classId, assessmentId)) return false;
  change(classId, piece => (piece['id'] === assessmentId ? { ...piece, isDraft: true } : piece));
  return true;
}
