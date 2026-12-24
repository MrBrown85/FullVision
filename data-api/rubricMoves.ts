// Whether a change to a rubric moves grades already given.
import { isSame } from './same.ts';
import type { RubricRow, WholeRubric } from './wholeRubric.ts';

const worth = ({ tagIds, weight, points }: RubricRow) => ({ tagIds: [...tagIds].sort(), weight, points });

/** A row's weight, points or competencies, the whole rubric's competencies, or a row taken off. New rows and words
    move none. */
export const movesGrades = (was: WholeRubric, now: WholeRubric): boolean =>
  !isSame([...was.tagIds].sort(), [...now.tagIds].sort()) ||
  was.rows.some(row => {
    const next = now.rows.find(({ id }) => id === row.id);
    return !next || !isSame(worth(row), worth(next));
  });
