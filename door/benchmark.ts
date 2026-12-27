// A reading benchmark's results (DIBELS): each window's reading levels, and who has moved since the window before.
import type { Benchmark, ReadingLevel, ReadingWindow } from '../data-api/benchmark.ts';
import { classReadings } from '../layer/grades/reading.ts';
import { pointsText } from '../layer/grades/words.ts';
import { DIBELS_LEVELS } from '../shared/constants.ts';
import { kept } from './changes.ts';
import { onPiece } from './classGrades.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import { idsIn } from './overall.ts';
import { levelsInOrder } from './results.ts';

export type { Benchmark, ReadingCount, ReadingLevel, ReadingMove, ReadingWindow } from '../data-api/benchmark.ts';

/** From the lowest. Each takes the colour of the level at its place: 1 to 4. */
const LEVELS = ['intensive', 'strategic', 'core', 'above'] as const;
type Key = (typeof LEVELS)[number];
const WINDOWS = { start: 'Beginning of Year', middle: 'Middle of Year', end: 'End of Year' } as const;

export function readingLevel(key: string): ReadingLevel {
  const own = LEVELS.find(level => level === key);
  return own ? { level: LEVELS.indexOf(own) + 1, name: DIBELS_LEVELS[own].label } : { level: 0, name: '' };
}

/** "Intensive" and "Strategic": the level names too long for a score's column. */
export const LONG_READINGS: readonly string[] = LEVELS.slice(0, 2).map(key => readingLevel(key).name);

type Period = ReturnType<typeof classReadings>['periods'][number];

const windowOf = ({ period, each, words, accuracy }: Period, order: readonly Key[]): ReadingWindow => ({
  name: WINDOWS[period],
  tested: each.length,
  words: words === null ? '' : pointsText(words),
  accuracy: accuracy === null ? '' : `${pointsText(accuracy)}%`,
  levels: order.map(key => ({
    ...readingLevel(key),
    readers: each
      .filter(({ level }) => level === key)
      .map(reading => ({
        studentId: reading.student,
        words: `${pointsText(reading.words)} words${reading.accuracy === null ? '' : ` · ${pointsText(reading.accuracy)}%`}`,
        correct: reading.words,
      })),
  })),
});

export const readBenchmark = kept((classId: ClassId, assessmentId: AssessmentId): Benchmark => {
  const students = idsIn(classId);
  const none: Benchmark = { total: students.length, windows: [], latest: null, moves: null };
  return onPiece(classId, assessmentId, none, (grades, piece) => {
    const { periods, moved } = classReadings(grades, students, piece);
    const order = levelsInOrder(classId).flatMap(({ level }) => LEVELS[level - 1] ?? []);
    const windows = periods.map(period => windowOf(period, order));
    const down = moved.filter(({ dir }) => dir < 0);
    return {
      total: students.length,
      windows,
      latest: windows.at(-1) ?? null,
      moves:
        windows.length < 2
          ? null
          : {
              up: moved.filter(({ dir }) => dir > 0).length,
              same: moved.filter(({ dir }) => dir === 0).length,
              down: down.map(({ student, from, to }) => ({
                studentId: student,
                from: readingLevel(from),
                to: readingLevel(to),
              })),
            },
    };
  });
});
