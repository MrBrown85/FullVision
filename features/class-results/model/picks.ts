// The parts of a chart that can be picked, and the students each holds.
import type { ReadingWindow } from '../../../data-api/benchmark.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { ResultRow, ResultsBy } from '../../../data-api/resultRows.ts';
import type { ScoreSpread } from '../../../data-api/scoreSpread.ts';

export interface Pick {
  readonly key: string;
  /** "Proficient on Communication", over the list. */
  readonly title: string;
  readonly students: readonly StudentId[];
}

export const rowKey = (by: ResultsBy, rowId: string, level: number): string => `${by}|${rowId}|${level}`;
export const bandKey = (points: string): string => `band|${points}`;
export const levelKey = (level: number): string => `level|${level}`;
export const windowKey = (window: string, level: number): string => `window|${window}|${level}`;

export const rowPicks = (by: ResultsBy, rows: readonly ResultRow[]): readonly Pick[] =>
  rows.flatMap(({ id, name, levels }) =>
    levels.map(({ level, name: word, students }) => ({
      key: rowKey(by, id, level),
      title: `${word} on ${name}`,
      students,
    })),
  );

export const spreadPicks = ({ bands, levels }: ScoreSpread): readonly Pick[] => [
  ...bands.map(({ points, students }) => ({ key: bandKey(points), title: `Scored ${points}`, students })),
  ...levels.map(({ level, name, students }) => ({ key: levelKey(level), title: name, students })),
];

export const readingPicks = (windows: readonly ReadingWindow[]): readonly Pick[] =>
  windows.flatMap(({ name: window, levels }) =>
    levels.map(({ level, name, readers }) => ({
      key: windowKey(window, level),
      title: `${name} at ${window}`,
      students: readers.map(({ studentId }) => studentId),
    })),
  );

/** The one picked, while it still holds someone. */
export const picked = (picks: readonly Pick[], key: string | null): Pick | null =>
  picks.find(pick => pick.key === key && pick.students.length > 0) ?? null;
