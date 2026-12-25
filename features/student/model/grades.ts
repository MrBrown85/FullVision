// The Grades tab: how the course grade is built, and every piece of the year so far, in groups.
import { kept } from '../../../data-api/changes.ts';
import type { Shown } from '../../../data-api/grades.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { PieceGroup } from '../../../data-api/pieceGroups.ts';
import { readCourseGrade, readGroupAverages, readPieceGroups } from '../../../data-api/pieceGroups.ts';
import type { StudentPiece } from '../../../data-api/studentPieces.ts';
import { readOutlook, readPieces } from '../../../data-api/studentPieces.ts';
import { LABELS } from './labels.ts';
import type { PieceFilter, PieceRow } from './pieces.ts';
import { countsOf, newestFirst, passes, rowOf } from './pieces.ts';
import type { RubricTable } from './rubricTables.ts';
import { rubricTablesOf } from './rubricTables.ts';
import { counted, monthOf } from './words.ts';

/** A `PieceGrouping`, or by month. */
export type GradesGrouping = 'category' | 'module' | 'type' | 'rubric' | 'date';

export const GROUPINGS: readonly { readonly id: GradesGrouping; readonly name: string }[] = [
  { id: 'category', name: LABELS.category },
  { id: 'module', name: LABELS.unit },
  { id: 'type', name: LABELS.type },
  { id: 'rubric', name: LABELS.rubric },
  { id: 'date', name: LABELS.date },
];

/** A part of the bar the course grade is built from, as wide as its category's weight. */
interface GradePart {
  readonly id: string;
  readonly name: string;
  readonly text: string;
  readonly level: number;
  readonly weight: number;
  /** "40% of the grade". */
  readonly share: string;
  readonly fill: number;
}

interface GradeGroup {
  readonly id: string;
  readonly name: string;
  /** "9 pieces · 40% of the grade", and "1 missing" beside it. */
  readonly about: string;
  readonly missing: string;
  /** Null for a month, which has none. */
  readonly grade: Shown | null;
  /** "Class B 78%", when it is asked for. */
  readonly classGrade: string;
  readonly rows: readonly PieceRow[];
}

export interface GradesTab {
  readonly grade: Shown;
  readonly parts: readonly GradePart[];
  /** The bar as one line, for a screen reader. */
  readonly said: string;
  readonly counts: Readonly<Record<PieceFilter, number>>;
  /** Empty by Rubric, which has `rubrics`. */
  readonly groups: readonly GradeGroup[];
  readonly rubrics: readonly RubricTable[];
  /** In place of the groups when there are none. '' when there are some. */
  readonly empty: string;
}

const shareOf = (weight: number) => `${weight}% of the grade`;
const NO_GRADE: Shown = { text: '—', level: 0 };

const partOf = ({ id, name, weight, grade, fill }: PieceGroup): GradePart => ({
  id,
  name,
  ...(grade ?? NO_GRADE),
  weight,
  share: shareOf(weight),
  fill,
});

const sayPart = ({ name, text, level, share }: GradePart) =>
  `${name} ${text === NO_GRADE.text && !level ? 'not yet graded' : text}, ${share}`;

function groupsBy(
  groups: readonly PieceGroup[],
  pieces: readonly StudentPiece[],
  averages: Readonly<Record<string, string>> | null,
  rowsOf: (those: readonly StudentPiece[]) => readonly PieceRow[],
): readonly GradeGroup[] {
  return groups.map(group => {
    const those = pieces.filter(({ id }) => group.pieces.includes(id));
    const missing = countsOf(those).missing;
    const about = [counted(those.length, 'piece'), group.weight > 0 && shareOf(group.weight)];
    return {
      id: group.id,
      name: group.name,
      about: about.filter(Boolean).join(' · '),
      missing: missing ? `${missing} missing` : '',
      grade: group.grade ?? NO_GRADE,
      classGrade: averages ? `Class ${averages[group.id] || '—'}` : '',
      rows: rowsOf(those),
    };
  });
}

/** The newest month first. */
function byMonth(
  pieces: readonly StudentPiece[],
  rowsOf: (those: readonly StudentPiece[]) => readonly PieceRow[],
): readonly GradeGroup[] {
  const months = [...new Set(newestFirst(pieces).map(({ date }) => date.slice(0, 7)))];
  return months.map(month => ({
    id: month,
    name: month ? monthOf(`${month}-01`) : LABELS.noDate,
    about: '',
    missing: '',
    grade: null,
    classGrade: '',
    rows: rowsOf(pieces.filter(({ date }) => date.slice(0, 7) === month)),
  }));
}

function emptyOf(by: GradesGrouping, hasSome: boolean, hasAny: boolean, isWhole: boolean): string {
  if (hasSome || !isWhole) return '';
  if (by === 'rubric') return LABELS.noRubrics;
  return hasAny ? LABELS.nothingPasses : LABELS.noAssessments;
}

/** `whole`: '' unless the class is known to be whole. Until then nothing says there is none. */
export const readGradesTab = kept(
  (
    classId: ClassId,
    studentId: StudentId,
    by: GradesGrouping,
    filter: PieceFilter,
    withClass: 'class' | '',
    whole: 'whole' | '',
  ): GradesTab => {
    const pieces = readPieces(classId, studentId);
    const hasPercent = readOutlook(classId, studentId).now !== null;
    const parts = readPieceGroups(classId, studentId, 'category')
      .filter(({ id, weight }) => id && weight > 0)
      .map(partOf);
    const rowsOf = (those: readonly StudentPiece[]) =>
      newestFirst(those.filter(passes(filter))).map(piece => rowOf(piece, hasPercent));
    const isGrouped = by !== 'rubric' && by !== 'date';
    const groups = isGrouped
      ? groupsBy(
          readPieceGroups(classId, studentId, by),
          pieces,
          withClass ? readGroupAverages(classId, by) : null,
          rowsOf,
        )
      : by === 'date'
        ? byMonth(pieces.filter(passes(filter)), rowsOf)
        : [];
    const rubrics = by === 'rubric' ? rubricTablesOf(classId, studentId, pieces.filter(passes(filter))) : [];
    return {
      grade: readCourseGrade(classId, studentId) ?? NO_GRADE,
      parts,
      said: parts.map(sayPart).join('; '),
      counts: countsOf(pieces),
      groups,
      rubrics,
      empty: emptyOf(by, groups.length + rubrics.length > 0, pieces.length > 0, Boolean(whole)),
    };
  },
);
