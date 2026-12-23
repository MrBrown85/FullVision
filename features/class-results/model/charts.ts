// The charts whole, for the Mac: what each part of one counts, says and is picked by.
import type { Shown } from '../../../data-api/grades.ts';
import type { RowId, StudentId } from '../../../data-api/ids.ts';
import type { ResultRow, ResultsBy } from '../../../data-api/resultRows.ts';
import type { LevelCount } from '../../../data-api/results.ts';
import type { ScoreSpread, SpreadDot, SpreadMark } from '../../../data-api/scoreSpread.ts';
import type { ResultsWay } from './look.ts';
import { WAYS } from './look.ts';
import { bandKey, levelKey, rowKey } from './picks.ts';
import { shareOf } from './ring.ts';
import type { Chart, ChartChoice } from './spread.ts';
import { bars, CHARTS, medianWords, placed, stacked } from './spread.ts';
import { countWords, scoredWords, strength } from './words.ts';

/** How many got one level on one row. */
interface CellOfRow {
  readonly key: string;
  readonly level: number;
  readonly count: number;
  readonly words: string;
  /** How strong its colour is, in percent. */
  readonly strength: number;
}

interface RowOfCounts {
  readonly id: RowId;
  readonly name: string;
  readonly cells: readonly CellOfRow[];
  readonly average: Shown;
}

export interface RowsShown {
  /** "by Rubric". */
  readonly name: string;
  /** What the teacher can choose between. Empty when the work is marked one way. */
  readonly ways: readonly ResultsWay[];
  readonly levels: readonly LevelCount[];
  readonly rows: readonly RowOfCounts[];
}

export function rowsShown(by: ResultsBy, rows: readonly ResultRow[], hasBoth: boolean): RowsShown | null {
  const [first] = rows;
  if (!first) return null;
  const most = Math.max(...rows.flatMap(({ levels }) => levels.map(({ students }) => students.length)));
  const rowOf = ({ id, name, average, levels }: ResultRow): RowOfCounts => {
    const cells = levels.map(({ level, name: word, students: { length: count } }) => {
      const words = countWords(count, word, name);
      return { key: rowKey(by, id, level), level, count, words, strength: strength(count, most) };
    });
    return { id, name, cells, average: { ...average, text: average.text || '—' } };
  };
  const name = WAYS.find(({ id }) => id === by)?.name ?? '';
  return { name, ways: hasBoth ? WAYS : [], levels: first.levels, rows: rows.map(rowOf) };
}

interface BarPart {
  readonly level: number;
  /** Of the chart's 150. */
  readonly height: number;
}

interface BarShown {
  readonly key: string;
  readonly points: string;
  readonly count: number;
  readonly words: string;
  /** From the top of the bar down. */
  readonly stack: readonly BarPart[];
}

interface SliceShown {
  readonly key: string;
  readonly level: number;
  readonly name: string;
  readonly points: string;
  readonly count: number;
  readonly share: string;
}

interface DotShown extends SpreadDot {
  /** Up from the foot. */
  readonly bottom: number;
}

/** Every place is from the chart's left, 0, to its right, 1, the way the class orders its levels. */
export interface SpreadShown {
  /** "as Bars". */
  readonly name: string;
  readonly charts: readonly ChartChoice[];
  readonly median: SpreadMark;
  readonly bars: readonly BarShown[];
  readonly slices: readonly SliceShown[];
  /** How many are in the donut. */
  readonly total: string;
  readonly dots: readonly DotShown[];
  readonly ticks: readonly SpreadMark[];
}

export function spreadShown(spread: ScoreSpread, chart: Chart, nameOf: (id: StudentId) => string): SpreadShown {
  const total = spread.levels.reduce((sum, { students }) => sum + students.length, 0);
  const across = <T extends SpreadMark>(mark: T): T => ({ ...mark, at: placed(spread, mark.at) });
  return {
    name: CHARTS.find(({ id }) => id === chart)?.shown ?? '',
    charts: CHARTS,
    median: { ...across(spread.median), words: medianWords(spread) },
    bars: bars(spread).map(bar => ({ ...bar, key: bandKey(bar.points), words: scoredWords(bar.count, bar.points) })),
    slices: spread.levels.map(({ level, name, points, students: { length: count } }) => {
      return { key: levelKey(level), level, name, points, count, share: shareOf(count, total) };
    }),
    total: `${total}`,
    dots: stacked(spread.dots).map(dot => ({ ...across(dot), words: `${nameOf(dot.studentId)}, ${dot.words}` })),
    ticks: spread.ticks.map(across),
  };
}
