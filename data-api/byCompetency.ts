// Grading rubric work by its competencies in place of its rubric (the Assignments page's Grade by Competencies). A
// competency that criteria feed shows their level, and a level set on it goes to each of them.
import type { Piece } from '../layer/grades/graded-class.ts';
import { competencyLevel } from '../layer/grades/piece.ts';
import { cssColor } from '../shared/names-and-dates.ts';
import { readAssessment } from './assessments.ts';
import { kept, keptForStudent } from './changes.ts';
import { keyOf, onPiece, WHOLE } from './classGrades.ts';
import type { AssessmentId, ClassId, CompetencyId, RowId, StudentId } from './ids.ts';
import { toRowId } from './ids.ts';
import type { MarkingLevel } from './marking.ts';
import { readFourLevels, readMarking } from './marking.ts';
import type { Cell, Level, Saved } from './marks.ts';
import { giveTo, levelOn, refusal } from './marks.ts';
import { layer } from './parts.ts';
import { rubricOf } from './rubricOf.ts';
import { undoably } from './typed.ts';

export interface CompetencyRow {
  readonly id: RowId;
  readonly name: string;
  /** Its words, where they say more than its name. */
  readonly words: string;
  /** Its section's. '' for a criterion, or a competency that has none. */
  readonly colour: string;
}

export interface CompetencyMark {
  /** 0 for none. */
  readonly level: number;
  readonly plusMinus: -1 | 0 | 1;
  /** Its criteria disagree, so this is the lowest, and takes no + or −. */
  readonly isMixed: boolean;
}

function rowOf(classId: ClassId, id: CompetencyId): readonly CompetencyRow[] {
  const competency = layer().things.read(classId, 'competency', id);
  if (!competency) return [];
  const { name, words, colour } = competency;
  const says = { name: name || (words ?? ''), words: words && words !== name ? words : '' };
  return [{ id: toRowId(id), ...says, colour: cssColor(colour) }];
}

/** The competencies some criteria feed, each once. One the whole rubric scores is worked out from them all, so it takes no
    level of its own. */
const fedBy = ({ rubric }: Piece): readonly CompetencyId[] =>
  rubric
    ? [...new Set(rubric.rows.flatMap(row => row.competencies))].filter(id => !rubric.competencies.includes(id))
    : [];

const pieceOf = (classId: ClassId, assessmentId: AssessmentId): Piece | null =>
  onPiece<Piece | null>(classId, assessmentId, null, (_, piece) => piece);

/** The competencies its criteria feed, then each criterion that feeds none. */
export const readCompetencyRows = kept((classId: ClassId, assessmentId: AssessmentId): readonly CompetencyRow[] => {
  const piece = pieceOf(classId, assessmentId);
  const loose = (rubricOf(classId, assessmentId)?.rows ?? [])
    .filter(({ competencies }) => !competencies.length)
    .map(({ id, name }) => ({ id, name, words: `${name}: counts toward the overall grade only`, colour: '' }));
  const ids = piece ? (piece.rubric ? fedBy(piece) : piece.competencies) : [];
  const rows = [...ids.flatMap(id => rowOf(classId, id)), ...loose];
  return rows.length ? rows : [{ id: WHOLE, name: 'Overall', words: 'Not linked to a competency', colour: '' }];
});

/** The competencies on the work that no part of its rubric scores: "Competencies Not in the Rubric". Each has a level of its
    own, which no grade counts. None on work with no rubric, whose competencies are its rows. */
export const readExtraRows = kept((classId: ClassId, assessmentId: AssessmentId): readonly CompetencyRow[] => {
  const { besides = [] } = layer().work.workOf(classId, assessmentId) ?? {};
  const own = pieceOf(classId, assessmentId)?.competencies ?? [];
  return own.filter(id => besides.includes(id)).flatMap(id => rowOf(classId, id));
});

const isExtra = ({ classId, assessmentId }: Cell, rowId: RowId): boolean =>
  readExtraRows(classId, assessmentId).some(({ id }) => id === rowId);

/** The levels a competency can be given: the rubric's, or the four on one that is not in the rubric. */
export const levelsFor = (cell: Cell, rowId: RowId): readonly MarkingLevel[] =>
  isExtra(cell, rowId) ? readFourLevels(cell.classId) : (readMarking(cell.classId, cell.assessmentId)?.levels ?? []);

const NONE: CompetencyMark = { level: 0, plusMinus: 0, isMixed: false };

export const readCompetencyMarks = keptForStudent(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): Readonly<Record<RowId, CompetencyMark>> => {
    const own = (rowId: RowId): CompetencyMark => {
      const level = levelOn({ classId, studentId, assessmentId }, rowId);
      return level ? { ...level, isMixed: false } : NONE;
    };
    const fed = onPiece(classId, assessmentId, new Map<string, CompetencyMark>(), (grades, piece) => {
      const marked = grades.mark(studentId, piece);
      const marks = fedBy(piece).map(id => {
        const from = competencyLevel(piece, marked, id, grades.of.scale);
        if (!from) return [id, NONE] as const;
        const { level, sign, isMixed } = from;
        return [id, { level, plusMinus: isMixed || !sign ? 0 : sign > 0 ? 1 : -1, isMixed }] as const;
      });
      return new Map<string, CompetencyMark>(marks);
    });
    return Object.fromEntries([
      ...readCompetencyRows(classId, assessmentId).map(({ id }) => [id, fed.get(id) ?? own(id)] as const),
      ...readExtraRows(classId, assessmentId).map(({ id }) => [id, own(id)] as const),
    ]);
  },
);

/** What a level set on a row is kept under: every criterion that feeds the competency, or the row itself. */
function keptUnder(classId: ClassId, assessmentId: AssessmentId, rowId: RowId) {
  const key = keyOf(rowId);
  const rows = rubricOf(classId, assessmentId)?.rows ?? [];
  const feeding = rows.filter(({ id, competencies }) => id === rowId || competencies.includes(key));
  if (feeding.length) return feeding.map(({ id }) => ({ criterion: id }));
  return [key ? { competency: key } : {}];
}

/** A level for a row, as it is saved: on each criterion that feeds it. */
export const partsFor = ({ classId, assessmentId }: Cell, rowId: RowId, level: Level | null) =>
  keptUnder(classId, assessmentId, rowId).map(at => ({
    part: 'level' as const,
    ...at,
    put: level && { level: level.level, sign: level.plusMinus },
  }));

/** Gives a competency a level, through every criterion that feeds it, or with null clears them. */
export function giveCompetencyLevel(cell: Cell, rowId: RowId, level: Level | null): Saved {
  const { classId, assessmentId } = cell;
  const isThere =
    readAssessment(classId, assessmentId)?.scoring === 'levels' &&
    [...readCompetencyRows(classId, assessmentId), ...readExtraRows(classId, assessmentId)].some(
      ({ id }) => id === rowId,
    );
  const why = refusal(cell, 'levels') ?? (isThere ? null : 'not found');
  return undoably(cell, () => giveTo(cell, why, partsFor(cell, rowId, level)));
}
