// Reading benchmarks: DIBELS 8, by the University of Oregon's goals for Grade 8 (July 2020). A record of reading, which
// counts toward no grade.
import type { StudentId } from '../ids.ts';
import type { Piece } from './graded-class.ts';
import type { Grades } from './grades.ts';
import type { Period } from './marked.ts';
import { direction, median, oneDecimal } from './numbers.ts';
import { isOut } from './piece.ts';

/** How much help a reading calls for, the most first. */
const LEVELS = ['intensive', 'strategic', 'core', 'above'] as const;
type ReadingLevel = (typeof LEVELS)[number];
const PERIODS = ['start', 'middle', 'end'] as const;

const GOALS: Readonly<Record<'words' | 'maze', Readonly<Record<Period, readonly [number, number, number]>>>> = {
  words: { start: [110, 125, 142], middle: [116, 131, 156], end: [121, 135, 159] },
  maze: { start: [16.5, 20, 24.5], middle: [19.5, 26, 32], end: [24.5, 28, 38] },
};

/** Where strategic, core and above start. */
export const goalsOf = (what: 'words' | 'maze', period: Period): readonly [number, number, number] =>
  GOALS[what][period];

export const readingLevel = (what: 'words' | 'maze', period: Period, score: number): ReadingLevel =>
  LEVELS[GOALS[what][period].filter(start => score >= start).length] ?? 'intensive';

/** Words right as a percent of words read. */
export const accuracyOf = (right: number, errors: number | null): number | null =>
  errors === null || !(right + errors > 0) ? null : oneDecimal((right / (right + errors)) * 100);

/** Half of each wrong one is taken off. */
export const mazeScore = (right: number, wrong: number | null): number => Math.max(0, right - (wrong ?? 0) / 2);

interface Reading {
  readonly period: Period;
  readonly words: number;
  readonly accuracy: number | null;
  readonly level: ReadingLevel;
}

/** One student's, the first of the year first. Missing and Excused has none. */
export function readingsOn(grades: Grades, student: StudentId, piece: Piece): readonly Reading[] {
  const marked = grades.mark(student, piece);
  if (piece.scoring !== 'reading' || isOut(marked)) return [];
  return PERIODS.flatMap(period => {
    const [words = null, errors = null] = marked.readings[period] ?? [];
    return words === null
      ? []
      : [{ period, words, accuracy: accuracyOf(words, errors), level: readingLevel('words', period, words) }];
  });
}

/** The class's, by when in the year, and who moved between the last two they were tested in. */
export function classReadings(grades: Grades, students: readonly StudentId[], piece: Piece) {
  const all = students.map(student => ({ student, readings: readingsOn(grades, student, piece) }));
  const periods = PERIODS.map(period => {
    const each = all.flatMap(({ student, readings }) => {
      const reading = readings.find(one => one.period === period);
      return reading ? [{ student, ...reading }] : [];
    });
    return {
      period,
      each,
      words: median(each.map(({ words }) => words)),
      accuracy: median(each.flatMap(({ accuracy }) => accuracy ?? [])),
    };
  }).filter(({ each }) => each.length > 0);
  const [before, latest] = [periods.at(-2), periods.at(-1)];
  const moved = (latest?.each ?? []).flatMap(({ student, level: to }) => {
    const from = before?.each.find(each => each.student === student)?.level;
    return from ? [{ student, from, to, dir: direction(LEVELS.indexOf(to) - LEVELS.indexOf(from)) }] : [];
  });
  return { periods, moved };
}
