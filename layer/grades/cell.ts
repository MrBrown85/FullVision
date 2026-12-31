// What one student has on one piece of work, as a cell of the Gradebook shows it.
import type { StudentId } from '../ids.ts';
import type { Piece } from './graded-class.ts';
import type { Grades } from './grades.ts';
import { sum } from './numbers.ts';
import { isOut, levelGiven, outOfFor, pointsGiven, rowLevel } from './piece.ts';
import { levelOfPoints, levelRead, pointsPercent } from './scale.ts';
import type { Level } from './scale.ts';
import { levelText, pointsText } from './words.ts';

type Cell =
  /** Nothing yet, whatever the day. A reading benchmark's levels are in reading.ts. */
  | { readonly kind: 'none' }
  | { readonly kind: 'missing' | 'excused' }
  | { readonly kind: 'complete' | 'incomplete' }
  /** `outOf`: the student's own total, when it isn't the piece's. `total`: what it is written out of, and `percent` is of. */
  | {
      readonly kind: 'points';
      readonly points: number;
      readonly outOf: number | null;
      readonly total: number;
      readonly percent: number;
      readonly level: Level;
      readonly text: string;
    }
  /** `percent`: what it counts as in its category. `level`: the whole level its colour is. */
  | {
      readonly kind: 'level';
      readonly value: number;
      readonly percent: number;
      readonly level: Level;
      readonly text: string;
    };

/** What points are written out of on work with no total, which counts in no grade. */
const USUAL_TOTAL = 100;

/** The grade given, Missing or Excused as well. */
export function givenOn(grades: Pick<Grades, 'of' | 'mark'>, student: StudentId, piece: Piece): Cell {
  const { of } = grades;
  const marked = grades.mark(student, piece);
  const { score, ownOutOf } = marked;
  if (piece.scoring === 'reading') return { kind: 'none' };
  if (piece.scoring === 'complete' && score !== null) return { kind: score ? 'complete' : 'incomplete' };
  if (piece.scoring === 'points' && score !== null) {
    const possible = outOfFor(piece, marked);
    const level = levelOfPoints(score, possible, of.scale);
    const total = possible > 0 ? possible : USUAL_TOTAL;
    const percent = (score / total) * 100;
    return { kind: 'points', points: score, outOf: ownOutOf, total, percent, level, text: pointsText(score) };
  }
  const value = levelGiven(piece, marked, of.scale) ?? 0;
  const points = pointsGiven(piece, marked, of.scale);
  if (!(value > 0) || !points) return { kind: 'none' };
  const percent = pointsPercent(points.earned, points.possible);
  return { kind: 'level', value, percent, level: levelRead(value), text: levelText(of, value, percent) };
}

/** The level given on a row of its rubric. Null: none, or the work is Missing or Excused. */
export function levelOnRow(grades: Grades, student: StudentId, piece: Piece, key: string): number | null {
  const row = piece.rubric?.rows.find(each => each.key === key);
  const marked = grades.mark(student, piece);
  return row && !isOut(marked) ? rowLevel(row, marked) : null;
}

/** Missing and Excused stand in place of the grade. */
export function cellOf(grades: Grades, student: StudentId, piece: Piece): Cell {
  const marked = grades.mark(student, piece);
  if (isOut(marked)) return { kind: marked.status === 'missing' ? 'missing' : 'excused' };
  return givenOn(grades, student, piece);
}

/** The levels given on one row over several pieces of work, each counted its piece's Factor times. 0 with none. */
export function averageOnRow(levels: readonly { readonly value: number; readonly piece: Piece }[]): number {
  const times = sum(levels.map(({ piece }) => piece.factor));
  return times > 0 ? sum(levels.map(({ value, piece }) => value * piece.factor)) / times : 0;
}

/** What is given on it out of 4, points or a level, to put students in order by. 0 for no grade. */
export function outOfFour(grades: Grades, student: StudentId, piece: Piece): number {
  const cell = cellOf(grades, student, piece);
  if (cell.kind === 'level') return cell.value;
  return cell.kind === 'points' ? (cell.points / (outOfFor(piece, grades.mark(student, piece)) || 100)) * 4 : 0;
}
