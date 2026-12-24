// Deleting a rubric: it goes with the levels, comments and ticks given on it, and the assessments that used it stay, with
// no rubric. The copies in other classes stay too. It waits 30 days in Recently Deleted
// (docs/decisions/2026-12-23-how-the-other-pages-work.md, Assignments 10), once the database keeps it
// (migrations/2026122401_rubric_recently_deleted.sql). Before that it is gone at once.
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf } from './check.ts';
import type { AssessmentId, ClassId, RubricId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { DeletedRubrics } from '../shared/data-recently-deleted-rubrics.ts';
import { getRubricById } from '../shared/data-rubrics.ts';
import { entriesOf, givenOn, roster } from './rubricSheets.ts';
import { readRubricUses } from './wholeRubric.ts';

/** How many students have a level on it, drafts too, on each assessment that uses it. */
export const readScoredByWork = kept((classId: ClassId, rubricId: RubricId): Readonly<Record<AssessmentId, number>> => {
  const rows = listOf(fieldsOf(getRubricById(classId, rubricId))['criteria']).map(fieldsOf);
  const students = roster(classId).map(({ id }) => toStudentId(id));
  const isScored = (assessmentId: AssessmentId) => (studentId: (typeof students)[number]) => {
    const entries = entriesOf(classId, studentId, assessmentId);
    return rows.some(row => givenOn(row, entries).level > 0);
  };
  return Object.fromEntries(
    readRubricUses(classId, rubricId).map(({ id }) => [id, students.filter(isScored(id)).length]),
  );
});

/** Whether a deleted rubric can be restored. */
export const areRubricsKept = kept((classId: ClassId): boolean => Boolean(DeletedRubrics.areKept(classId)));

export function deleteRubric(classId: ClassId, rubricId: RubricId): void {
  if (!may(classId, 'edit') || !getRubricById(classId, rubricId)) return;
  DeletedRubrics.remove(classId, rubricId).catch(() => undefined); // the sync dot says so
  noteChoice();
}
