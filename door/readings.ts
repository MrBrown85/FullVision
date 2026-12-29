// One student's reading benchmark (DIBELS): the numbers entered in one window, what they come to, and saving them.
import type { Cell, Saved } from '../data-api/marks.ts';
import type { ReadingCuts, ReadingField, Readings, WindowKey } from '../data-api/readings.ts';
import type { Json } from '../layer/change.ts';
import type { Period } from '../layer/grades/marked.ts';
import { accuracyOf, goalsOf, mazeScore, readingLevel as levelFor } from '../layer/grades/reading.ts';
import { pointsText } from '../layer/grades/words.ts';
import { amount } from '../layer/reads.ts';
import { DIBELS_PERIOD_NAMES, dibelsPeriodFor } from '../shared/constants.ts';
import { readingLevel } from './benchmark.ts';
import { kept, noteChoice } from './changes.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { giveTo, refusal } from './marks.ts';
import { layer } from './parts.ts';
import { markOn } from './separate.ts';
import { undoably } from './typed.ts';

export type { ReadingCuts, ReadingField, Readings, ReadingWindowName, WindowKey } from '../data-api/readings.ts';

/** The three times of year, from September. */
const WINDOWS = ['boy', 'moy', 'eoy'] as const;
const PERIODS: Readonly<Record<WindowKey, Period>> = { boy: 'start', moy: 'middle', eoy: 'end' };
/** As they are kept: in this order. */
const FIELDS = ['orfWrc', 'orfErrors', 'mazeCorrect', 'mazeIncorrect'] as const;
type Numbers = Readonly<Record<ReadingField, number | null>>;

const picked = new Map<AssessmentId, WindowKey>(); // until the page is loaded again

/** Shows another window of a piece, which it stays on. */
export function pickWindow(assessmentId: AssessmentId, window: WindowKey): void {
  picked.set(assessmentId, window);
  noteChoice();
}

const windowOf = (classId: ClassId, assessmentId: AssessmentId): WindowKey => {
  const today = dibelsPeriodFor(layer().today(classId));
  return picked.get(assessmentId) ?? WINDOWS.find(window => window === today) ?? 'boy';
};

function numbersIn(cell: Cell, window: WindowKey): Numbers {
  const held = Object.values(markOn(cell).parts).find(
    ({ part, period }) => part === 'reading' && period === PERIODS[window],
  )?.put;
  const [orfWrc = null, orfErrors = null, mazeCorrect = null, mazeIncorrect = null] = Array.isArray(held)
    ? held.map((each: Json) => amount(each))
    : [];
  return { orfWrc, orfErrors, mazeCorrect, mazeIncorrect };
}

const cutsOf = (what: 'words' | 'maze', window: WindowKey): ReadingCuts => {
  const [strategic, core, above] = goalsOf(what, PERIODS[window]);
  return { above, core, strategic };
};

const textOf = (number: number | null): string => (number === null ? '' : String(number));

export const readReadings = kept((classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): Readings => {
  const window = windowOf(classId, assessmentId);
  const numbers = numbersIn({ classId, studentId, assessmentId }, window);
  const { orfWrc: words, mazeCorrect: right } = numbers;
  const adjusted = right === null ? null : mazeScore(right, numbers.mazeIncorrect);
  const accuracy = words === null ? null : accuracyOf(words, numbers.orfErrors);
  return {
    windows: WINDOWS.map(key => ({ key, name: DIBELS_PERIOD_NAMES[key], isPicked: key === window })),
    numbers: {
      orfWrc: textOf(words),
      orfErrors: textOf(numbers.orfErrors),
      mazeCorrect: textOf(right),
      mazeIncorrect: textOf(numbers.mazeIncorrect),
    },
    accuracy: accuracy === null ? '' : `${accuracy}%`,
    adjusted: adjusted === null ? '' : pointsText(adjusted),
    fluency: words === null ? null : readingLevel(levelFor('words', PERIODS[window], words)),
    maze: adjusted === null ? null : readingLevel(levelFor('maze', PERIODS[window], adjusted)),
    fluencyCuts: cutsOf('words', window),
    mazeCuts: cutsOf('maze', window),
  };
});

/** Without its decimals. Null for anything that isn't a number from 0 up. */
function countOf(typed: string): number | null {
  const number = typed ? Math.floor(Number(typed)) : NaN;
  return number >= 0 && Number.isFinite(number) ? number : null;
}

/** Saves one number in a window, unless it is as it was. Its decimals go, and anything that isn't a number from 0 up
    clears it. */
export function typeReading(cell: Cell, window: WindowKey, field: ReadingField, text: string): Saved {
  const now = numbersIn(cell, window);
  if (text.trim() === textOf(now[field])) return { saved: true };
  const next = { ...now, [field]: countOf(text.trim()) };
  const put = FIELDS.some(each => next[each] !== null) ? FIELDS.map(each => next[each]) : null;
  return undoably(cell, () =>
    giveTo(cell, refusal(cell, 'dibels'), [{ part: 'reading', period: PERIODS[window], put }]),
  );
}

/** They come with the class. */
export const lookForReadings = (_classId: ClassId): void => undefined;
