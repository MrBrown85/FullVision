// A reading benchmark's open card: one window of the year for the whole class, with how many are at each level.
import type { ReadingLevel } from '../../../data-api/benchmark.ts';
import { readingLevel } from '../../../data-api/benchmark.ts';
import { kept } from '../../../data-api/changes.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Status } from '../../../data-api/marks.ts';
import { headerOf } from '../../../data-api/printGrades.ts';
import { readAssignments } from '../../../data-api/classAssignments.ts';
import { dayOf, shortDayWords } from '../../../data-api/dayNumbers.ts';
import { readMark } from '../../../data-api/marks.ts';
import type { ReadingCuts, ReadingField, Readings, ReadingWindowName, WindowKey } from '../../../data-api/readings.ts';
import { readReadings, typeReading } from '../../../data-api/readings.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { Told } from './told.ts';
import { refusedOf } from './told.ts';

export interface ReadingRow {
  readonly studentId: StudentId;
  readonly name: string;
  readonly status: Status | null;
  readonly isLocked: boolean;
  readonly readings: Readings;
}

interface LevelTally {
  readonly name: string;
  readonly counts: readonly (ReadingLevel & { readonly count: number })[];
}

export interface BenchmarkCard {
  readonly window: WindowKey;
  readonly windows: readonly ReadingWindowName[];
  /** "12 of 28 tested" */
  readonly tested: string;
  readonly tallies: readonly LevelTally[];
  /** The window's cut points for both tests, in a sentence each. */
  readonly cuts: string;
  readonly rows: readonly ReadingRow[];
}

const LEVELS = ['above', 'core', 'strategic', 'intensive'] as const;
const cutWords = ({ above, core, strategic }: ReadingCuts): string =>
  `Above ${above}, Core ${core}, Strategic ${strategic}.`;

/** A student marked Missing or Excused is one of the class, but not tested, nor at a level. */
function talliesOf(rows: readonly ReadingRow[]): readonly LevelTally[] {
  const open = rows.filter(({ isLocked }) => !isLocked);
  const tally = (name: string, of: (readings: Readings) => ReadingLevel | null): LevelTally => ({
    name,
    counts: LEVELS.map(key => {
      const at = readingLevel(key);
      return { ...at, count: open.filter(({ readings }) => of(readings)?.level === at.level).length };
    }),
  });
  return [tally('ORF', ({ fluency }) => fluency), tally('Maze', ({ maze }) => maze)];
}

/** Null when there is nobody to show. */
export const readBenchmarkCard = kept(
  (classId: ClassId, assessmentId: AssessmentId, students: readonly StudentId[]): BenchmarkCard | null => {
    const rows = readStudents(classId, 'lastName')
      .filter(({ id }) => students.includes(id))
      .map(({ id, name }) => {
        const mark = readMark({ classId, assessmentId, studentId: id });
        const readings = readReadings(classId, id, assessmentId);
        return { studentId: id, name, status: mark.status, isLocked: mark.locked, readings };
      });
    const [first] = rows;
    if (!first) return null;
    const { windows, fluencyCuts, mazeCuts } = first.readings;
    const shown = windows.find(({ isPicked }) => isPicked);
    const tested = rows.filter(({ isLocked, readings }) => !isLocked && (readings.fluency || readings.maze)).length;
    return {
      window: shown?.key ?? 'boy',
      windows,
      tested: `${tested} of ${rows.length} tested`,
      tallies: talliesOf(rows),
      cuts:
        `Grade 8 ${shown?.name.toLowerCase() ?? ''} cut points. ORF words correct: ${cutWords(fluencyCuts)} ` +
        `Maze adjusted (correct − incorrect ÷ 2): ${cutWords(mazeCuts)}`,
      rows,
    };
  },
);

/** Saves one number, when its box is left. */
export const numberLeft = (
  cell: Parameters<typeof typeReading>[0],
  window: WindowKey,
  field: ReadingField,
  text: string,
): Told | null => refusedOf(typeReading(cell, window, field, text));

const dayWritten = (iso: string): string => {
  const day = dayOf(iso);
  return day === null ? '' : `${shortDayWords(day)}, ${iso.slice(0, 4)}`;
};

/** What is over the printed class sheet, and what its file is called. */
export function sheetAbout(classId: ClassId, assessmentId: AssessmentId, window: string) {
  const work = readAssignments(classId).find(({ id }) => id === assessmentId);
  const { className, block } = headerOf(classId);
  const title = work?.title || 'DIBELS 8 Benchmark';
  const named = className.toLowerCase().includes(block.toLowerCase()) ? className : `${className} ${block}`;
  return {
    title,
    about: [className, window, dayWritten(work?.assigned ?? '')].filter(Boolean).join(' · '),
    file: [title, named, window],
  };
}
