// The class on one piece of work: what each student counts for, their average, and how they spread.
import type { AssessmentId, StudentId } from '../ids.ts';
import { cellOf } from './cell.ts';
import type { GradedClass, Piece } from './graded-class.ts';
import { hasPoints, keysOf } from './graded-class.ts';
import type { Grades } from './grades.ts';
import type { Marked } from './marked.ts';
import { clamp, mean, median, oneDecimal, onPaper, sum } from './numbers.ts';
import { levelOfPoints, levelRead, percentOf } from './scale.ts';
import type { Level } from './scale.ts';
import { figure, levelText, NONE, percentText, pointsText } from './words.ts';

interface On {
  readonly piece: Piece;
  /** Only this row of it, or this competency. */
  readonly row?: string;
  /** On work in levels, only what this reads of a mark. Null: it has no level there. */
  readonly levelIn?: (marked: Marked) => number | null;
  /** Points as the level they reach. */
  readonly isInLevels?: boolean;
}

/** What one student counts for. */
interface Counts {
  /** A level, or points. */
  readonly value: number;
  readonly percent: number;
  /** What points are out of, for this student. 0 for a level. */
  readonly outOf: number;
}

/** The levels under a row, or under every row that says something of a competency. */
function rowValue(grades: Grades, student: StudentId, piece: Piece, row: string): number | null {
  const { levels } = grades.mark(student, piece);
  const rows = piece.rubric?.rows ?? [];
  const isWhole = piece.rubric?.competencies.some(id => id === row);
  const feeding = rows.filter(({ competencies }) => isWhole || competencies.some(id => id === row));
  const keys = feeding.length ? feeding.map(({ key }) => key) : keysOf(piece).filter(key => key === row);
  return mean(keys.flatMap(key => (key || levels.size === 1 ? (levels.get(key)?.value ?? []) : [])));
}

/** Null: they are left out. Excused always is. Missing is 0 on points, and in a Letter class on anything; elsewhere it says
    nothing of a level. */
function countsFor(grades: Grades, student: StudentId, { piece, row, levelIn, isInLevels }: On): Counts | null {
  const { scale, style } = grades.of;
  const marked = grades.mark(student, piece);
  const { status } = marked;
  const level = (value: number | null): Counts | null =>
    value === null ? null : { value, percent: percentOf(value, scale), outOf: 0 };
  if (piece.scoring === 'reading' || status === 'excused') return null;
  if (hasPoints(piece)) {
    if (isInLevels) return level(grades.levelOn(student, piece));
    const points = grades.pointsOn(student, piece);
    return points && { value: points.earned, outOf: points.possible, percent: (points.earned / points.possible) * 100 };
  }
  if (status === 'missing') return style === 'letter' ? level(0) : null;
  if (levelIn) return level(levelIn(marked));
  if (row !== undefined) return level(rowValue(grades, student, piece, row));
  const cell = cellOf(grades, student, piece);
  return cell.kind === 'level' ? { value: cell.value, percent: cell.percent, outOf: 0 } : null;
}

/** Who counts in a class average, and as what. Every class average on a piece of work asks this. */
export const allCounts = (grades: Grades, students: readonly StudentId[], on: On) =>
  students.flatMap(student => {
    const counts = countsFor(grades, student, on);
    return counts ? [{ student, ...counts }] : [];
  });

interface Column {
  readonly piece: Piece;
  readonly isPoints: boolean;
  /** Someone's total isn't the piece's, so points can't be lined up and only the % is said. */
  readonly isMixed: boolean;
}

function columnOf({ piece, isInLevels }: On, counts: readonly Counts[]): Column {
  const isPoints = hasPoints(piece) && !isInLevels;
  return { piece, isPoints, isMixed: isPoints && counts.some(({ outOf }) => onPaper(outOf) !== onPaper(piece.outOf)) };
}

export interface ColumnAverage extends Column {
  /** A level, or points. */
  readonly value: number;
  /** Points: all earned over all possible. Levels: the mean of the students' own, never the mean level's. */
  readonly percent: number;
  readonly count: number;
}

/** Null when nobody counts. */
export function columnAverage(grades: Grades, students: readonly StudentId[], on: On): ColumnAverage | null {
  const counts = allCounts(grades, students, on);
  const value = mean(counts.map(each => each.value));
  if (value === null) return null;
  const column = columnOf(on, counts);
  const percent = column.isPoints
    ? (sum(counts.map(each => each.value)) / sum(counts.map(({ outOf }) => outOf))) * 100
    : (mean(counts.map(each => each.percent)) ?? 0);
  return { ...column, value, percent, count: counts.length };
}

/** An average that is a level. All Missing in a Letter class is 0%. */
export function averageLevelText(of: GradedClass, value: number, percent: number): string {
  if (value > 0) return levelText(of, value, percent);
  return of.style === 'letter' ? '0%' : NONE;
}

const averagePoints = ({ value, piece }: ColumnAverage): string =>
  `${pointsText(oneDecimal(value))}/${pointsText(piece.outOf)}`;

/** full: "7.4/10 · 74%". points: "7.4/10". short: "74%". Levels are the same in each. */
export function averageText(
  of: GradedClass,
  average: ColumnAverage | null,
  how: 'full' | 'points' | 'short' = 'full',
): string {
  if (!average) return NONE;
  const { value, isPoints, isMixed, piece } = average;
  const percent = percentText(average.percent);
  if (!isPoints) return averageLevelText(of, value, average.percent);
  if (isMixed || how === 'short' || piece.scoring === 'complete') return percent;
  return how === 'points' ? averagePoints(average) : `${averagePoints(average)} · ${percent}`;
}

interface End {
  readonly value: number;
  readonly percent: number;
}
export interface Spread extends Column {
  /** The lowest first. */
  readonly each: readonly (Counts & { readonly student: StudentId; readonly level: Level })[];
  readonly median: End;
  readonly low: End;
  readonly high: End;
}

/** Null when nobody counts. */
export function columnSpread(grades: Grades, students: readonly StudentId[], on: On): Spread | null {
  const counts = allCounts(grades, students, on).sort((one, other) => one.value - other.value);
  if (!counts.length) return null;
  const column = columnOf(on, counts);
  const { scale } = grades.of;
  const [values, percents] = [counts.map(each => each.value), counts.map(each => each.percent)];
  return {
    ...column,
    each: counts.map(each => ({
      ...each,
      level: (column.isPoints ? levelOfPoints(each.value, each.outOf, scale) : levelRead(each.value)) || 1,
    })),
    median: { value: median(values) ?? 0, percent: median(percents) ?? 0 },
    low: { value: Math.min(...values), percent: Math.min(...percents) },
    high: { value: Math.max(...values), percent: Math.max(...percents) },
  };
}

/** "38/50", "76%" or "3.0". */
export function spreadText(of: GradedClass, spread: Spread, which: 'median' | 'low' | 'high'): string {
  const { value, percent } = spread[which];
  if (!spread.isPoints) return averageLevelText(of, value, percent);
  return spread.isMixed ? percentText(percent) : `${pointsText(oneDecimal(value))}/${pointsText(spread.piece.outOf)}`;
}

/** "63–100%", "1.0–4.0" or "18–50/50". */
export function rangeText({ style }: GradedClass, { low, high, isPoints, isMixed, piece }: Spread): string {
  if (isPoints ? isMixed : style === 'letter') {
    return `${percentText(low.percent).slice(0, -1)}–${percentText(high.percent)}`;
  }
  if (!isPoints) return `${figure(low.value)}–${high.value > 0 ? figure(high.value) : NONE}`;
  return `${pointsText(oneDecimal(low.value))}–${pointsText(oneDecimal(high.value))}/${pointsText(piece.outOf)}`;
}

interface PointsBand {
  readonly from: number;
  readonly to: number;
  readonly students: readonly { readonly student: StudentId; readonly level: Level }[];
}

/** A points piece's scores in bands, the lowest first: a tenth of its total each, or `size`. The last runs to the total and
    holds any extra credit. Someone with a total of their own is where their % falls on the piece's. */
export function pointsBands(
  grades: Grades,
  students: readonly StudentId[],
  piece: Piece,
  size = Math.max(1, Math.round(piece.outOf / 10)),
): readonly PointsBand[] {
  const { outOf } = piece;
  if (piece.scoring !== 'points' || !(outOf > 0)) return [];
  const count = Math.max(1, Math.floor(outOf / size));
  const each = columnSpread(grades, students, { piece })?.each ?? [];
  const bandOf = ({ value, outOf: own }: Counts): number =>
    clamp(Math.floor(((value / own) * outOf) / size), 0, count - 1);
  return Array.from({ length: count }, (_, at) => ({
    from: at * size,
    to: at === count - 1 ? outOf : (at + 1) * size - 1,
    students: each.filter(counts => bandOf(counts) === at).map(({ student, level }) => ({ student, level })),
  }));
}

/** The points each level takes on a piece: "under 25", "25–32". Null: no score reaches it. */
export function levelPoints({ scale }: GradedClass, { outOf }: Piece): Readonly<Partial<Record<Level, string>>> {
  const starts = scale.starts.map(({ min, level }) => ({ level, from: Math.ceil((min / 100) * outOf - 1e-9) }));
  return Object.fromEntries(
    starts.map(({ level, from }) => {
      const above = starts.map(each => each.from).filter(start => start > from);
      const next = above.length ? Math.min(...above) : null;
      const to = next === null ? outOf : next - 1;
      const range = pointsText(from) + (to > from ? `–${pointsText(to)}` : '');
      return [level, from <= 0 && next !== null ? `under ${pointsText(next)}` : range];
    }),
  );
}

/** The work before it in its category that is scored the same way and has an average, the latest first. */
export function earlierLikeIt(grades: Grades, students: readonly StudentId[], piece: Piece, most = 3) {
  const isLike = ({ id, date, category, scoring }: Piece): boolean =>
    id !== piece.id && date !== '' && date < piece.date && category === piece.category && scoring === piece.scoring;
  const found: { readonly work: AssessmentId; readonly average: ColumnAverage }[] = [];
  // The later made come last, so on one day they are first here.
  const latest = grades.of.work.filter(each => !each.isDraft && isLike(each)).reverse();
  for (const each of latest.sort((one, other) => other.date.localeCompare(one.date))) {
    const average = found.length < most && columnAverage(grades, students, { piece: each });
    if (average) found.push({ work: each.id, average });
  }
  return piece.scoring === 'reading' ? [] : found;
}
