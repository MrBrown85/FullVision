// What there is to print of a piece of work, or of a rubric by itself, and for whom.
import type { Printable, PrintedWork, SheetStudent } from '../data-api/printable.ts';
import { pointsText } from '../layer/grades/words.ts';
import { displayNameWithLast, formatDate } from '../shared/data-utilities.ts';
import { readAssessment } from './assessments.ts';
import { kept } from './changes.ts';
import type { AssessmentId, ClassId, RubricId } from './ids.ts';
import { isHere } from './open.ts';
import { layer } from './parts.ts';
import { isScoredOn } from './sheetMarks.ts';
import { ownRubric, rubricOn, shapeOf } from './sheetRubric.ts';
import type { Shown } from './sheetRubric.ts';
import { everyone } from './students.ts';

export { keepRubricPrinting, readKeptRubricPrinting } from '../data-api/rubricPrinting.ts';
export type { KeptPrinting, Printable, PrintedWork, SheetStudent } from '../data-api/printable.ts';

/** The work that uses a rubric, newest first. */
export const readPrintedWork = kept((classId: ClassId, rubricId: RubricId): readonly PrintedWork[] =>
  layer()
    .work.list(classId)
    .filter(({ rubric }) => rubric === rubricId)
    .sort((one, other) => other.assigned.localeCompare(one.assigned))
    .map(({ id, title, assigned }) => ({ id, title: title || 'Untitled', date: assigned && formatDate(assigned) })),
);

function ofRubric(classId: ClassId, rubric: Shown): Pick<Printable, 'kind' | 'rubricId' | 'about' | 'rubric'> {
  const count = rubric.rows.length;
  const about = `${rubric.name} · ${count} ${count === 1 ? 'Criterion' : 'Criteria'}`;
  return { kind: 'rubric', rubricId: rubric.id, about, rubric: shapeOf(classId, rubric) };
}

/** Null for a reading benchmark, which prints a sheet of its own, and for what is gone. */
export const readPrintable = kept((classId: ClassId, assessmentId: AssessmentId): Printable | null => {
  const piece = readAssessment(classId, assessmentId);
  if (!piece || piece.scoring === 'dibels') return null;
  const rubric = rubricOn(classId, assessmentId);
  const description = layer().work.read(classId, assessmentId)?.description ?? '';
  const top = { title: piece.title || rubric?.name || 'Untitled', hasDescription: description.trim() !== '' };
  if (rubric) return { ...top, ...ofRubric(classId, rubric) };
  return piece.scoring === 'complete'
    ? { ...top, kind: 'complete', rubricId: null, about: 'Complete or Incomplete', rubric: null }
    : { ...top, kind: 'points', rubricId: null, about: `Out of ${pointsText(piece.outOf ?? 0)}`, rubric: null };
});

export const readPrintableRubric = kept((classId: ClassId, rubricId: RubricId): Printable | null => {
  const rubric = ownRubric(classId, rubricId);
  return rubric && { title: rubric.name || 'Untitled', hasDescription: false, ...ofRubric(classId, rubric) };
});

/** The class by last name, and who has something to print. */
export const readSheetStudents = kept((classId: ClassId, assessmentId: AssessmentId): readonly SheetStudent[] =>
  everyone(classId).flatMap(({ id }) => {
    const student = layer()
      .students.list(classId)
      .find(each => each.id === id);
    const isScored = isScoredOn({ classId, studentId: id, assessmentId });
    return student ? [{ id, name: displayNameWithLast(student), isScored }] : [];
  }),
);

/** Whether the class's drafts and returned grades have loaded. They come with the class. */
export const canPrint = (classId: ClassId): boolean => isHere(classId);
