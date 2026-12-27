// What one student's mark comes to on one piece of work: a level, and points in the course %.
import type { CompetencyId } from '../ids.ts';
import { hasPoints, keysOf } from './graded-class.ts';
import type { Piece, Row } from './graded-class.ts';
import type { Given, Marked } from './marked.ts';
import { clamp, mean, sum } from './numbers.ts';
import { levelOfPoints, pointsOfLevel } from './scale.ts';
import type { Scale } from './scale.ts';

export interface Points {
  readonly earned: number;
  readonly possible: number;
}

/** Extra credit stops at twice the total. */
export const MOST_CREDIT = 2;

export const isOut = ({ status }: Marked): boolean => status === 'missing' || status === 'excused';

/** What the piece is out of for this student. */
export const outOfFor = ({ outOf }: Piece, { ownOutOf }: Marked): number => ownOutOf ?? outOf;

/** A + or − goes a third of the way to what the next level is worth. */
function worthOf({ points }: Row, { level, sign }: Given): number {
  const own = points[level - 1] ?? 0;
  return own + ((points[level - 1 + sign] ?? own) - own) / 3;
}

export const mostOn = ({ points }: Row): number => Math.max(0, ...points);
const isUsual = ({ points }: Row): boolean => points.every((worth, at) => worth === at + 1);

/** Each scored row's weight. Where none has any, they weigh the same. */
const weigh = <T extends { readonly row: Row }>(rows: readonly T[]): readonly (T & { readonly weight: number })[] => {
  const isWeighed = rows.some(({ row }) => row.weight > 0);
  return rows.map(each => ({ ...each, weight: isWeighed ? each.row.weight : 1 }));
};

const scoredRows = (rows: readonly Row[], { levels }: Marked) =>
  weigh(
    rows.flatMap(row => {
      const level = levels.get(row.key);
      return level ? [{ row, worth: worthOf(row, level) }] : [];
    }),
  );

/** One row's level, as a share of the most it is worth. Null: it has none. */
export function rowLevel(row: Row, { levels }: Marked): number | null {
  const level = levels.get(row.key);
  const most = mostOn(row);
  return level && most > 0 ? clamp((worthOf(row, level) / most) * 4, 0, 4) : null;
}

/** The rows' levels together, by weight. Null: no row has one. */
export function rubricLevel(rows: readonly Row[], marked: Marked): number | null {
  const scored = scoredRows(rows, marked);
  if (!scored.length) return null;
  const total = sum(scored.map(({ row, worth, weight }) => (mostOn(row) > 0 ? weight * (worth / mostOn(row)) * 4 : 0)));
  return clamp(total / sum(scored.map(({ weight }) => weight)), 0, 4);
}

/** The levels that count: those under what the piece is about now. One left from before counts for nothing, and one for
    the whole of the piece counts only when there is no other. */
function levelsNow(piece: Piece, { levels }: Marked): readonly number[] {
  return keysOf(piece).flatMap(key => {
    const level = levels.get(key);
    return level && (key || levels.size === 1) ? [level.value] : [];
  });
}

/** Whatever its status. Null: no grade was given. */
export function levelGiven(piece: Piece, marked: Marked, scale: Scale): number | null {
  if (hasPoints(piece)) {
    const outOf = outOfFor(piece, marked);
    return marked.score === null || !(outOf > 0) ? null : levelOfPoints(marked.score, outOf, scale);
  }
  return piece.rubric ? rubricLevel(piece.rubric.rows, marked) : mean(levelsNow(piece, marked));
}

/** Null: it doesn't count, or no grade was given. Missing is 0; whoever asks says whether that counts. */
export function levelOn(piece: Piece, marked: Marked, scale: Scale): number | null {
  if (piece.scoring === 'reading' || marked.status === 'excused') return null;
  return marked.status === 'missing' ? 0 : levelGiven(piece, marked, scale);
}

/** Every row at the most it is worth. */
export const rubricMost = (rows: readonly Row[]): number =>
  sum(weigh(rows.map(row => ({ row }))).map(({ row, weight }) => weight * mostOn(row)));

/** What the piece is out of in the course %, before its Factor. */
export function pointsIn(piece: Piece): number {
  if (hasPoints(piece)) return piece.outOf;
  return piece.rubric ? rubricMost(piece.rubric.rows) : 4;
}

/** Whatever its status. A row worth 1 to 4 counts each level as its percent of 4; one with points of its own keeps them. */
export function pointsGiven(piece: Piece, marked: Marked, scale: Scale): Points | null {
  if (hasPoints(piece)) {
    const [possible, { score }] = [outOfFor(piece, marked), marked];
    return score === null ? null : { earned: clamp(score, 0, possible * MOST_CREDIT), possible };
  }
  if (!piece.rubric) {
    const level = levelGiven(piece, marked, scale);
    return level === null ? null : { earned: pointsOfLevel(level, scale), possible: 4 };
  }
  const scored = scoredRows(piece.rubric.rows, marked);
  return {
    earned: sum(scored.map(({ row, worth, weight }) => weight * (isUsual(row) ? pointsOfLevel(worth, scale) : worth))),
    possible: sum(scored.map(({ row, weight }) => weight * mostOn(row))),
  };
}

/** Its points in the course %, before its Factor. Null: it doesn't count. Missing is 0 of all of them. */
export function pointsOn(piece: Piece, marked: Marked, scale: Scale): Points | null {
  if (piece.scoring === 'reading' || marked.status === 'excused') return null;
  const isMissing = marked.status === 'missing';
  const most = hasPoints(piece) ? outOfFor(piece, marked) : pointsIn(piece);
  const points = isMissing ? { earned: 0, possible: most } : pointsGiven(piece, marked, scale);
  return points && points.possible > 0 ? points : null;
}

/** A competency's one level on a piece: where the rows it is graded by disagree, the lowest. Null: it has none. */
export function competencyLevel(
  piece: Piece,
  marked: Marked,
  competency: CompetencyId,
  scale: Scale,
): (Given & { readonly isMixed: boolean }) | null {
  const { rubric } = piece;
  if (rubric?.competencies.includes(competency)) {
    const average = rubricLevel(rubric.rows, marked);
    const level = average === null ? 0 : levelOfPoints(average, 4, scale);
    return level ? { level, sign: 0, value: level, isMixed: false } : null;
  }
  const rows = rubric ? rubric.rows.filter(row => row.competencies.includes(competency)) : [];
  const levels = (rubric ? rows.map(({ key }) => key) : [competency]).flatMap(key => marked.levels.get(key) ?? []);
  const lowest = [...levels].sort((one, other) => one.value - other.value)[0];
  return lowest ? { ...lowest, isMixed: levels.some(({ value }) => value !== lowest.value) } : null;
}
