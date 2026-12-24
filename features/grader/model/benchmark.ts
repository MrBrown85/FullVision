// A reading benchmark in the Grader: its windows, its two measures, and what the numbers come to.
import type { ReadingLevel } from '../../../data-api/benchmark.ts';
import type { ReadingCuts, ReadingField, Readings, ReadingWindowName, WindowKey } from '../../../data-api/readings.ts';
import { LABELS } from './labels.ts';

interface MeasureBox {
  readonly field: ReadingField;
  readonly label: string;
  readonly spoken: string;
  readonly text: string;
}

/** What the numbers come to. */
interface MeasureFigure {
  readonly label: string;
  /** "97%" or "Core", and — until there is one. */
  readonly text: string;
  /** Its colour: 1 to 4, or 0. */
  readonly level: number;
}

interface Measure {
  readonly name: string;
  readonly hint: string;
  readonly boxes: readonly MeasureBox[];
  readonly figures: readonly MeasureFigure[];
}

export interface GraderBenchmark {
  /** The one that is open. A number is saved in it (numberLeft). */
  readonly window: WindowKey;
  readonly windows: readonly ReadingWindowName[];
  readonly measures: readonly Measure[];
  /** At the foot, in place of a grade: "ORF" and "Maze". */
  readonly foot: readonly MeasureFigure[];
}

const cutWords = ({ above, core, strategic }: ReadingCuts): string =>
  `Above ${above}, Core ${core}, Strategic ${strategic}.`;

const figure = (label: string, text: string): MeasureFigure => ({ label, text: text || '—', level: 0 });
const levelFigure = (label: string, reading: ReadingLevel | null): MeasureFigure => ({
  label,
  text: reading?.name ?? '—',
  level: reading?.level ?? 0,
});

export function benchmarkOf(readings: Readings): GraderBenchmark {
  const { numbers, fluency, maze } = readings;
  const box = (field: ReadingField, label: string, spoken = label) => ({ field, label, spoken, text: numbers[field] });
  return {
    window: readings.windows.find(({ isPicked }) => isPicked)?.key ?? 'boy',
    windows: readings.windows,
    measures: [
      {
        name: LABELS.fluency,
        hint: `Words read correctly and errors in the one-minute passage. Grade 8 cut points: ${cutWords(readings.fluencyCuts)}`,
        boxes: [box('orfWrc', 'Words Correct', 'Words correct'), box('orfErrors', 'Errors')],
        figures: [figure('Accuracy', readings.accuracy), levelFigure('Level', fluency)],
      },
      {
        name: LABELS.maze,
        hint: `Correct and incorrect answers. Adjusted = correct − incorrect ÷ 2. Cut points: ${cutWords(readings.mazeCuts)}`,
        boxes: [box('mazeCorrect', 'Correct', 'Maze correct'), box('mazeIncorrect', 'Incorrect', 'Maze incorrect')],
        figures: [figure('Adjusted', readings.adjusted), levelFigure('Level', maze)],
      },
    ],
    foot: [levelFigure(LABELS.fluencyShort, fluency), levelFigure(LABELS.maze, maze)],
  };
}
