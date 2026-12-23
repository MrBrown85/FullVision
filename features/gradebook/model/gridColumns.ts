// The grid's columns, left to right, and where each one is.
import type { Assessment } from '../../../data-api/assessments.ts';
import type { Column } from '../../../data-api/columns.ts';
import type { CellShown } from '../../../data-api/grades.ts';
import type { AssessmentId, StudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { COLUMN, READING } from './gridSize.ts';

/** The page's two views. */
export type View = 'scores' | 'competencies';

export interface GridColumn {
  readonly key: string;
  readonly assessment: Assessment;
  /** The one row of the work it shows, in Competencies. Null in Scores, which shows the whole piece. */
  readonly row: Column | null;
  /** From the first column's left edge. */
  readonly left: number;
  readonly width: number;
  /** The first of its assessment's columns, after another's. */
  readonly startsGroup: boolean;
  /** Every second assessment is shaded. */
  readonly isAlt: boolean;
}

/** An assessment, and the columns under it. */
export interface Group {
  readonly assessment: Assessment;
  readonly columns: readonly GridColumn[];
  readonly width: number;
}

/** The reading benchmarks that say "Intensive" or "Strategic" of a student on the page: too long for a score's column. */
export const longReadings = (
  assessments: readonly Assessment[],
  students: readonly Student[],
  shown: (studentId: StudentId, assessmentId: AssessmentId) => CellShown,
): readonly AssessmentId[] => {
  const isLong = ({ kind, level }: CellShown) => kind === 'dibels' && (level === 1 || level === 2);
  return assessments
    .filter(({ id, scoring }) => scoring === 'dibels' && students.some(student => isLong(shown(student.id, id))))
    .map(({ id }) => id);
};

/** Scores: one column each. Not told which benchmarks have long readings, it leaves room in all of them. */
export function scoreColumns(assessments: readonly Assessment[], long?: readonly string[]): readonly GridColumn[] {
  let end = 0;
  return assessments.map(assessment => {
    const isWide = assessment.scoring === 'dibels' && (long?.includes(assessment.id) ?? true);
    const [left, width] = [end, isWide ? READING : COLUMN];
    end += width;
    return { key: assessment.id, assessment, row: null, left, width, startsGroup: false, isAlt: false };
  });
}

/** A code's width, and a criterion's, whose name is longer. */
const CODE = 54;
const NAME = 96;
/** The least an assessment's title needs. */
const TITLE = 120;

/** Competencies: each assessment's rows side by side, wide enough for its title. One with no row left is not shown. */
export function competencyGroups(
  assessments: readonly Assessment[],
  rows: readonly (readonly Column[])[],
): readonly Group[] {
  const groups: Group[] = [];
  let left = 0;
  for (const [i, assessment] of assessments.entries()) {
    const own = rows[i] ?? [];
    if (!own.length) continue;
    const isNamed = own.some(({ takes, isCode }) => takes === 'row' && !isCode);
    const width = Math.max(isNamed ? NAME : CODE, Math.ceil(TITLE / own.length));
    const [start, group] = [left, groups.length];
    const columns = own.map((row, at) => ({
      key: `${assessment.id} ${row.rowId}`,
      assessment,
      row,
      left: start + at * width,
      width,
      startsGroup: at === 0 && group > 0,
      isAlt: group % 2 === 1,
    }));
    left += own.length * width;
    groups.push({ assessment, columns, width: own.length * width });
  }
  return groups;
}
