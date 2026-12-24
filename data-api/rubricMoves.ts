// Whether a change to a rubric moves grades already given, and for how many students.
import { kept } from './changes.ts';
import { textOf } from './check.ts';
import type { ClassId, RubricId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { entriesOf, roster } from './rubricSheets.ts';
import { isSame } from './same.ts';
import type { RubricRow, WholeRubric } from './wholeRubric.ts';
import { readRubricUses } from './wholeRubric.ts';

/** How many students have a level on it, on any assessment that uses it. */
export const readScoredOn = kept((classId: ClassId, rubricId: RubricId): number => {
  const uses = readRubricUses(classId, rubricId).map(({ id }) => id);
  return roster(classId).filter(({ id }) =>
    uses.some(use => entriesOf(classId, toStudentId(id), use).some(({ score }) => Number(textOf(score)) > 0)),
  ).length;
});

const worth = ({ tagIds, weight, points }: RubricRow) => ({ tagIds: [...tagIds].sort(), weight, points });

/** A row's weight, points or competencies, the whole rubric's competencies, or a row taken off. New rows and words
    move none. */
export const movesGrades = (was: WholeRubric, now: WholeRubric): boolean =>
  !isSame([...was.tagIds].sort(), [...now.tagIds].sort()) ||
  was.rows.some(row => {
    const next = now.rows.find(({ id }) => id === row.id);
    return !next || !isSame(worth(row), worth(next));
  });
