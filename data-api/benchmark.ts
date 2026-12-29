// A reading benchmark's results (DIBELS): each window's reading levels, and who has moved since the window before.
import { kept } from './changes.ts';
import { fieldsOf, handBack, listOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { dibelsClassResults, levelBands } from '../shared/calc.ts';
import { DIBELS_LEVELS, DIBELS_PERIOD_NAMES, formatPoints } from '../shared/constants.ts';
import { DIBELS_PERIODS } from '../shared/data-dibels.ts';
import { pieceOf } from './piece.ts';
import { everyone } from './students.ts';

/** From the lowest. Each takes the colour of the level at its place: 1 to 4. */
const LEVELS = ['intensive', 'strategic', 'core', 'above'] as const;

export interface ReadingLevel {
  readonly level: number;
  /** "Strategic". */
  readonly name: string;
}

interface Reader {
  readonly studentId: StudentId;
  /** "98 words · 97%". */
  readonly words: string;
  /** Words read correctly, for putting readers in order. */
  readonly correct: number;
}

export interface ReadingCount extends ReadingLevel {
  readonly readers: readonly Reader[];
}

/** One time of year the class is tested. */
export interface ReadingWindow {
  /** "Middle of Year". */
  readonly name: string;
  readonly tested: number;
  /** The median words read correctly. */
  readonly words: string;
  /** The median accuracy, "97%". '' when no errors were entered. */
  readonly accuracy: string;
  /** In the class's order. */
  readonly levels: readonly ReadingCount[];
}

export interface ReadingMove {
  readonly studentId: StudentId;
  readonly from: ReadingLevel;
  readonly to: ReadingLevel;
}

/** Since the window before. */
interface ReadingMoves {
  readonly up: number;
  readonly same: number;
  readonly down: readonly ReadingMove[];
}

export interface Benchmark {
  readonly total: number;
  readonly windows: readonly ReadingWindow[];
  /** The last one anyone was tested in. */
  readonly latest: ReadingWindow | null;
  /** Null until two windows are tested. */
  readonly moves: ReadingMoves | null;
}

export const readingLevel = (key: string): ReadingLevel => ({
  level: LEVELS.findIndex(level => level === key) + 1,
  name: textOf(fieldsOf(fieldsOf(DIBELS_LEVELS)[key])['label']),
});

/** "Intensive" and "Strategic": the level names too long for a score's column. */
export const LONG_READINGS: readonly string[] = LEVELS.slice(0, 2).map(key => readingLevel(key).name);

type Results = ReturnType<typeof dibelsClassResults>;

function windowOf(classId: ClassId, { periods, rows }: Results, key: string): ReadingWindow | null {
  const period = periods[key];
  if (!period) return null;
  const readerOf = (id: string): readonly Reader[] => {
    const row = rows[id]?.[key];
    if (!row) return [];
    const accuracy = row.accuracy === null ? '' : ` · ${textOf(formatPoints(row.accuracy))}%`;
    return [
      { studentId: toStudentId(id), words: `${textOf(formatPoints(row.wrc))} words${accuracy}`, correct: row.wrc },
    ];
  };
  const isLowFirst = levelBands(classId)[0]?.level === 1;
  const order = isLowFirst ? LEVELS : [...LEVELS].reverse();
  return {
    name: textOf(fieldsOf(DIBELS_PERIOD_NAMES)[key]),
    tested: period.tested,
    words: period.medianWrc === null ? '' : textOf(formatPoints(period.medianWrc)),
    accuracy: period.medianAccuracy === null ? '' : `${textOf(formatPoints(period.medianAccuracy))}%`,
    levels: order.map(level => ({ ...readingLevel(level), readers: (period.ids[level] ?? []).flatMap(readerOf) })),
  };
}

export const readBenchmark = kept((classId: ClassId, assessmentId: AssessmentId): Benchmark => {
  const students = everyone(classId);
  const results = dibelsClassResults(classId, students, handBack(pieceOf(classId, assessmentId) ?? {}));
  const latest = textOf(results.latest);
  const { moved } = results;
  const read = (key: string) => windowOf(classId, results, key);
  return {
    total: students.length,
    windows: listOf(DIBELS_PERIODS).flatMap(key => read(textOf(key)) ?? []),
    latest: latest ? read(latest) : null,
    moves: results.previous
      ? {
          up: moved.up.length,
          same: moved.same.length,
          down: moved.down.map(({ sid, from, to }) => ({
            studentId: toStudentId(sid),
            from: readingLevel(from),
            to: readingLevel(to),
          })),
        }
      : null,
  };
});
