// One student's reading benchmark (DIBELS): the numbers entered in one window, what they come to, and saving them.
import type { ReadingLevel } from './benchmark.ts';
import { readingLevel } from './benchmark.ts';
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, numberOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import './layer.ts';
import {
  DIBELS_CUTS,
  DIBELS_PERIOD_NAMES,
  dibelsAccuracy,
  dibelsLevel,
  dibelsMazeAdjusted,
  dibelsPeriodFor,
  formatPoints,
} from '../shared/constants.ts';
import { getDibelsScore, loadDibelsScores } from '../shared/data-dibels.ts';
import { courseToday } from '../shared/data.ts';
import { Grader } from '../shared/grader.ts';
import type { Cell, Saved } from './marks.ts';
import { refusal, save } from './marks.ts';
import { undoably } from './typed.ts';

/** The three times of year, from September. */
const WINDOWS = ['boy', 'moy', 'eoy'] as const;
export type WindowKey = (typeof WINDOWS)[number];

/** The four numbers a teacher enters. */
export type ReadingField = 'orfWrc' | 'orfErrors' | 'mazeCorrect' | 'mazeIncorrect';

export interface ReadingWindowName {
  readonly key: WindowKey;
  /** "Middle of Year". */
  readonly name: string;
  readonly isPicked: boolean;
}

/** The lowest number for each level above Intensive. */
export interface ReadingCuts {
  readonly above: number;
  readonly core: number;
  readonly strategic: number;
}

export interface Readings {
  readonly windows: readonly ReadingWindowName[];
  /** As they were entered, '' for none. */
  readonly numbers: Readonly<Record<ReadingField, string>>;
  /** "97%", and the Maze's half marks off. '' until there is something to work out. */
  readonly accuracy: string;
  readonly adjusted: string;
  /** Null until it has been read. */
  readonly fluency: ReadingLevel | null;
  readonly maze: ReadingLevel | null;
  readonly fluencyCuts: ReadingCuts;
  readonly mazeCuts: ReadingCuts;
}

const picked = new Map<AssessmentId, WindowKey>(); // until the page is loaded again

/** Shows another window of a piece, which it stays on. */
export function pickWindow(assessmentId: AssessmentId, window: WindowKey): void {
  picked.set(assessmentId, window);
  noteChoice();
}

const windowOf = (classId: ClassId, assessmentId: AssessmentId): WindowKey => {
  const today = dibelsPeriodFor(textOf(courseToday(classId)));
  return picked.get(assessmentId) ?? WINDOWS.find(window => window === today) ?? 'boy';
};

const cutsOf = (measure: string, window: WindowKey): ReadingCuts => {
  const cuts = fieldsOf(fieldsOf(fieldsOf(DIBELS_CUTS)[measure])[window]);
  const [above, core, strategic] = [cuts['above'], cuts['core'], cuts['strategic']].map(cut => numberOf(cut) ?? 0);
  return { above: above ?? 0, core: core ?? 0, strategic: strategic ?? 0 };
};

export const readReadings = kept((classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): Readings => {
  const window = windowOf(classId, assessmentId);
  const row = fieldsOf(getDibelsScore(classId, studentId, assessmentId, window));
  const adjusted = dibelsMazeAdjusted(row['mazeCorrect'], row['mazeIncorrect']);
  const accuracy = dibelsAccuracy(row['orfWrc'], row['orfErrors']);
  const [fluency, maze] = [dibelsLevel('orf', window, row['orfWrc']), dibelsLevel('maze', window, adjusted)];
  return {
    windows: WINDOWS.map(key => ({
      key,
      name: textOf(fieldsOf(DIBELS_PERIOD_NAMES)[key]),
      isPicked: key === window,
    })),
    numbers: {
      orfWrc: textOf(row['orfWrc']),
      orfErrors: textOf(row['orfErrors']),
      mazeCorrect: textOf(row['mazeCorrect']),
      mazeIncorrect: textOf(row['mazeIncorrect']),
    },
    accuracy: accuracy === null ? '' : `${accuracy}%`,
    adjusted: adjusted === null ? '' : formatPoints(adjusted),
    fluency: fluency ? readingLevel(fluency) : null,
    maze: maze ? readingLevel(maze) : null,
    fluencyCuts: cutsOf('orf', window),
    mazeCuts: cutsOf('maze', window),
  };
});

/** Saves one number in a window, unless it is as it was. Its decimals go, and anything that isn't a number from 0 up
    clears it. */
export function typeReading(cell: Cell, window: WindowKey, field: ReadingField, text: string): Saved {
  const { classId, studentId, assessmentId } = cell;
  const saved = () => fieldsOf(getDibelsScore(classId, studentId, assessmentId, window));
  if (text.trim() === textOf(saved()[field])) return { saved: true };
  const write = (): unknown =>
    Grader.setDibels(classId, studentId, assessmentId, window, { ...saved(), [field]: text.trim() });
  return undoably(cell, () => save(cell, refusal(cell, 'dibels'), write));
}

const asked = new Set<ClassId>();

/** Asks the server for a class's benchmark numbers, once: they don't come with the class. */
export function lookForReadings(classId: ClassId): void {
  if (asked.has(classId)) return;
  asked.add(classId);
  loadDibelsScores(classId).catch(() => asked.delete(classId));
}
