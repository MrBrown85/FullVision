// Assigning a Draft, so students see it and it takes grades, and turning assigned work back to a Draft.
import { remember } from '../data-api/undo.ts';
import { editsOf } from '../layer/things.ts';
import { may } from './access.ts';
import { kept } from './changes.ts';
import type { AssessmentId, ChangeId, ClassId } from './ids.ts';
import { layer } from './parts.ts';

/** Whether any student has a mark or work in on it. While one does it can't go back to a Draft. */
export const hasStudentWork = kept((classId: ClassId, assessmentId: AssessmentId): boolean =>
  layer().work.isBegun(classId, assessmentId),
);

/** Assigns the Drafts among these. A Date Assigned already past moves to today, and one ahead is kept. The due date never
 * moves. Answers with how many, and the change that takes it back: one with work or a grade by then stays assigned. */
export function assignDrafts(
  classId: ClassId,
  ids: readonly AssessmentId[],
): { readonly count: number; readonly change: ChangeId | null } {
  const { work } = layer();
  const drafts = work.list(classId).filter(({ id, isDraft }) => isDraft && ids.includes(id));
  if (!may(classId, 'edit') || !work.assign(classId, ids)) return { count: 0, change: null };
  const canGoBack = () =>
    drafts.filter(({ id }) => layer().work.read(classId, id)?.isDraft === false && !hasStudentWork(classId, id));
  const change = remember({
    classId,
    cell: null,
    isApart: true,
    stands: () => may(classId, 'edit') && canGoBack().length > 0,
    takeBack: () => {
      const back = canGoBack().flatMap(({ id, assigned }) => editsOf('assessment', id, { isDraft: true, assigned }));
      layer().changes.add(classId, back);
      return () => assignDrafts(classId, ids).count > 0;
    },
  });
  return { count: drafts.length, change };
}

/** Turns it back to a Draft, so no student sees it. False, and nothing changed, once a student has anything on it. */
export const unassign = (classId: ClassId, assessmentId: AssessmentId): boolean =>
  may(classId, 'edit') && layer().work.toDraft(classId, assessmentId) !== null;
