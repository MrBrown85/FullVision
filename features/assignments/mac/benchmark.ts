// A reading benchmark's open card for the Mac: one window of the year, a row for each student, as plain figures.
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Cell, Status } from '../../../data-api/marks.ts';
import type { ReadingField, ReadingWindowName, WindowKey } from '../../../data-api/readings.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { ReadingRow } from '../model/benchmark.ts';
import { numberLeft, readBenchmarkCard, sheetAbout } from '../model/benchmark.ts';
import type { WorkTold } from './answer.ts';
import { toldOf } from './answer.ts';

interface BenchmarkFigure {
  /** What is typed in it. '' for one worked out. */
  readonly field: ReadingField | null;
  readonly text: string;
  /** 1 to 4, its colour. 0 for a plain figure. */
  readonly level: number;
}

interface BenchmarkRow {
  readonly studentId: StudentId;
  readonly name: string;
  readonly status: Status | null;
  readonly isLocked: boolean;
  /** Words Correct, Errors, Accuracy, ORF Level, Correct, Incorrect, Adjusted, Maze Level. */
  readonly figures: readonly BenchmarkFigure[];
}

interface BenchmarkCount {
  readonly level: number;
  readonly name: string;
  readonly count: number;
}

interface BenchmarkTally {
  readonly name: string;
  readonly counts: readonly BenchmarkCount[];
}

export interface BenchmarkTable {
  readonly window: WindowKey;
  readonly windows: readonly ReadingWindowName[];
  readonly tested: string;
  readonly tallies: readonly BenchmarkTally[];
  readonly cuts: string;
  readonly rows: readonly BenchmarkRow[];
}

const NAMES: Readonly<Record<Status, string>> = { missing: 'Missing', excused: 'Excused', late: '' };

function figuresOf({ readings }: ReadingRow): readonly BenchmarkFigure[] {
  const { numbers, accuracy, adjusted, fluency, maze } = readings;
  const typed = (field: ReadingField): BenchmarkFigure => ({ field, text: numbers[field], level: 0 });
  const worked = (text: string, level = 0): BenchmarkFigure => ({ field: null, text, level });
  return [
    typed('orfWrc'),
    typed('orfErrors'),
    worked(accuracy),
    worked(fluency?.name ?? '', fluency?.level ?? 0),
    typed('mazeCorrect'),
    typed('mazeIncorrect'),
    worked(adjusted),
    worked(maze?.name ?? '', maze?.level ?? 0),
  ];
}

export function readBenchmarkTable(
  classId: ClassId,
  assessmentId: AssessmentId,
  students: readonly StudentId[],
): BenchmarkTable | null {
  const card = readBenchmarkCard(classId, assessmentId, students);
  if (!card) return null;
  return {
    window: card.window,
    windows: card.windows,
    tested: card.tested,
    cuts: card.cuts,
    tallies: card.tallies.map(({ name, counts }) => ({
      name,
      counts: counts.map(({ level, name: called, count }) => ({ level, name: called, count })),
    })),
    rows: card.rows.map(row => {
      const { studentId, name, status, isLocked } = row;
      return { studentId, name, status, isLocked, figures: figuresOf(row) };
    }),
  };
}

export const cardNumberLeft = (cell: Cell, window: WindowKey, field: ReadingField, text: string): WorkTold | null =>
  toldOf(numberLeft(cell, window, field, text));

interface ClassSheetRow {
  readonly name: string;
  readonly figures: readonly string[];
}

/** Print Class Sheet: the window showing, for everyone in the class. */
export interface ClassSheet {
  readonly title: string;
  readonly about: string;
  readonly cuts: string;
  readonly rows: readonly ClassSheetRow[];
  /** The parts of its file's name. */
  readonly file: readonly string[];
}

export function readClassSheet(classId: ClassId, assessmentId: AssessmentId): ClassSheet | null {
  const everyone = readStudents(classId, 'lastName').map(({ id }) => id);
  const card = readBenchmarkCard(classId, assessmentId, everyone);
  if (!card) return null;
  const window = card.windows.find(({ isPicked }) => isPicked)?.name ?? '';
  return {
    ...sheetAbout(classId, assessmentId, window),
    cuts: card.cuts,
    rows: card.rows.map(row => ({
      name: row.name,
      figures: [...figuresOf(row).map(({ text }) => text), row.status ? NAMES[row.status] : ''],
    })),
  };
}
