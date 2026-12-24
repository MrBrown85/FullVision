// What the Competencies view shows in a cell: a level on one row of the work, or the score on the whole of it.
import { kept } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, RowId, StudentId } from './ids.ts';
import './layer.ts';
import { competencyLevelFromCriteria, pointsPossibleFor, rubricCriteriaForTag } from '../shared/calc.ts';
import {
  formatPoints,
  formatScoreLevel,
  parsePointsInput,
  pointsPctHtml,
  scoreLevelText,
} from '../shared/constants.ts';
import { getPointsScore } from '../shared/data-scoring.ts';
import { getScores } from '../shared/data-shape-upgrades.ts';
import type { Cell } from './marks.ts';
import { pieceOf } from './piece.ts';

export interface RowShown {
  /** "3+", '' for none. */
  readonly text: string;
  readonly level: number;
  /** "Proficient +". */
  readonly word: string;
  /** Its criteria disagree, so this is the lowest. */
  readonly mixed: boolean;
  /** Scored by the whole rubric, whose criteria come to this percent. '' for any other row. */
  readonly wholePercent: string;
}

type Fields = Readonly<Record<string, unknown>>;

/** "85.9%", or "86%" with no digits. The shared formatter ends extra credit with its "bonus" tag, which a screen draws
    itself. */
const percentOf = (points: number | null, outOf: number, digits: 0 | 1): string =>
  textOf(pointsPctHtml(points, outOf, digits)).split('<')[0] ?? '';

function entryOf(classId: ClassId, studentId: StudentId, piece: Fields, rowId: RowId): Fields {
  if (listOf(rubricCriteriaForTag(classId, piece, rowId)).length)
    return fieldsOf(competencyLevelFromCriteria(classId, studentId, piece, rowId));
  const entries = listOf(fieldsOf(getScores(classId))[studentId]).map(fieldsOf);
  return entries.find(entry => entry['assessmentId'] === piece['id'] && entry['tagId'] === rowId) ?? {};
}

export const readRowShown = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId, rowId: RowId): RowShown => {
    const entry = entryOf(classId, studentId, pieceOf(classId, assessmentId) ?? {}, rowId);
    const level = numberOf(entry['score']) ?? 0;
    return {
      text: formatScoreLevel(level, entry['mod']),
      level,
      word: textOf(scoreLevelText(level, entry['mod'])),
      mixed: entry['mixed'] === true,
      wholePercent: entry['whole'] === true ? percentOf(numberOf(entry['average']), 4, 0) : '',
    };
  },
);

export interface PointsShown {
  /** "33.5". */
  readonly points: string;
  readonly outOf: string;
  /** "83.8%". */
  readonly percent: string;
  /** Over the total: extra credit. */
  readonly bonus: boolean;
}

function pointsShown({ classId, studentId, assessmentId }: Cell, points: number | null): PointsShown | null {
  const total = numberOf(pointsPossibleFor(classId, studentId, pieceOf(classId, assessmentId) ?? {})) || 100;
  if (points === null) return null;
  return {
    points: formatPoints(points),
    outOf: formatPoints(total),
    percent: percentOf(points, total, 1),
    bonus: points > total,
  };
}

/** A student's points, out of their own total. Null when they have none. */
export const readPointsShown = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): PointsShown | null =>
    pointsShown({ classId, studentId, assessmentId }, numberOf(getPointsScore(classId, studentId, assessmentId))),
);

/** What points being typed would come to, before they are saved. Null for a blank box, or one that can't be a score. */
export function pointsTyped(cell: Cell, text: string): PointsShown | null {
  const total = numberOf(
    pointsPossibleFor(cell.classId, cell.studentId, pieceOf(cell.classId, cell.assessmentId) ?? {}),
  );
  return pointsShown(cell, parsePointsInput(text, total ?? 100));
}
