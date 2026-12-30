// How the class did on one piece of work, row by row, and who has what on it.
import type { CompetencyId, StudentId } from '../ids.ts';
import { cellOf } from './cell.ts';
import { allCounts } from './column.ts';
import { hasPoints } from './graded-class.ts';
import type { Piece, Row } from './graded-class.ts';
import type { Grades } from './grades.ts';
import type { Marked } from './marked.ts';
import { mean } from './numbers.ts';
import { competencyLevel, rowLevel } from './piece.ts';
import { readingsOn } from './reading.ts';
import type { Level } from './scale.ts';
import { wordLevel } from './words.ts';

export interface RowResult {
  /** Those with a level on it. Someone Missing has none, and can still count in the average. */
  readonly each: readonly { readonly student: StudentId; readonly level: Level }[];
  /** Null when nobody counts. */
  readonly average: number | null;
  /** The mean of the students' own. */
  readonly percent: number;
}

function resultOf(
  grades: Grades,
  students: readonly StudentId[],
  piece: Piece,
  levelIn: (marked: Marked) => number | null,
): RowResult {
  // A row worth nothing gives no level.
  const above0 = (marked: Marked): number | null => levelIn(marked) || null;
  const counts = piece.scoring === 'levels' ? allCounts(grades, students, { piece, levelIn: above0 }) : [];
  return {
    each: counts.flatMap(({ student, value }) => (value > 0 ? [{ student, level: wordLevel(value) }] : [])),
    average: mean(counts.map(({ value }) => value)),
    percent: mean(counts.map(({ percent }) => percent)) ?? 0,
  };
}

const rowResult = (grades: Grades, students: readonly StudentId[], piece: Piece, row: Row) => ({
  row: row.key,
  ...resultOf(grades, students, piece, marked => rowLevel(row, marked)),
});

/** By its rubric's rows. Empty: it has none. */
export const byRow = (grades: Grades, students: readonly StudentId[], piece: Piece) =>
  (piece.rubric?.rows ?? []).map(row => rowResult(grades, students, piece, row));

/** The competencies a piece is graded on, each once: a rubric's rows' in their order, then the whole rubric's. */
function competenciesOn({ rubric, competencies }: Piece): readonly CompetencyId[] {
  return rubric
    ? [...new Set([...rubric.rows.flatMap(row => row.competencies), ...rubric.competencies])]
    : competencies;
}

/** By competency, then a rubric's rows that say something of none. One the whole rubric gives a level has no line of its
    own: it is all of the rows together. */
export function byCompetency(grades: Grades, students: readonly StudentId[], piece: Piece) {
  if (hasPoints(piece) || piece.scoring === 'reading') return [];
  const { rubric } = piece;
  const own = competenciesOn(piece);
  const loose = (rubric?.rows ?? []).filter(row => !row.competencies.length);
  return [
    ...own
      .filter(competency => !rubric?.competencies.includes(competency))
      .map(competency => ({
        competency,
        ...resultOf(grades, students, piece, marked => {
          return competencyLevel(piece, marked, competency, grades.of.scale)?.value ?? null;
        }),
      })),
    ...loose.map(row => rowResult(grades, students, piece, row)),
  ];
}

type Has = 'scored' | 'missing' | 'excused' | 'unmarked';

/** What each student has on it. Late work keeps its score, and is scored too. */
export function whoHasWhat(grades: Grades, students: readonly StudentId[], piece: Piece) {
  const has = (student: StudentId): Has => {
    const { kind } = cellOf(grades, student, piece);
    if (kind === 'missing' || kind === 'excused') return kind;
    return kind === 'none' && !readingsOn(grades, student, piece).length ? 'unmarked' : 'scored';
  };
  const each = students.map(student => ({ student, has: has(student) }));
  const those = (what: Has): readonly StudentId[] => each.flatMap(one => (one.has === what ? [one.student] : []));
  return {
    scored: those('scored'),
    missing: those('missing'),
    excused: those('excused'),
    unmarked: those('unmarked'),
    late: students.filter(student => grades.mark(student, piece).status === 'late'),
  };
}
