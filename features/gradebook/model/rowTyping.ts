// What a key does to a score in the Competencies view, where most of them save at once.
import type { Assessment } from '../../../data-api/assessments.ts';
import type { Column } from '../../../data-api/columns.ts';
import type { CellShown } from '../../../data-api/grades.ts';
import type { LevelNumber } from '../../../data-api/marks.ts';
import { hasStatus } from './cellWords.ts';
import type { Typed } from './typing.ts';
import { BENCHMARK_WORDS, boxStart, LEVEL_WORDS, RUBRIC_WORDS, statusWords } from './typing.ts';

export type RowTyped =
  | Typed
  | { readonly level: LevelNumber }
  | { readonly sign: 1 | -1 }
  | { readonly complete: boolean }
  | { readonly clears: true };

const LEVELS: Readonly<Record<string, LevelNumber>> = { 1: 1, 2: 2, 3: 3, 4: 4 };
const SIGNS: Readonly<Record<string, 1 | -1>> = { '+': 1, '=': 1, '-': -1, _: -1 };
const COMPLETE: Readonly<Record<string, boolean>> = { c: true, 1: true, i: false, x: false };

const isClear = (key: string): boolean => key === '0' || key === 'Backspace' || key === 'Delete';

/** Complete or Incomplete by letter, points in a box, and a level by its number, + or −. 0 is a score on points. */
function typedOn(key: string, scoring: Assessment['scoring']): RowTyped | null {
  if (scoring === 'complete') {
    const complete = COMPLETE[key.toLowerCase()];
    return complete === undefined ? (isClear(key) ? { clears: true } : null) : { complete };
  }
  if (scoring === 'points' && /^[0-9]$/.test(key)) return { opensWith: key };
  if (isClear(key)) return { clears: true };
  if (scoring === 'points') return null;
  const [level, sign] = [LEVELS[key], SIGNS[key]];
  return level ? { level } : sign ? { sign } : null;
}

const isScoring = (key: string): boolean => /^[0-9]$/.test(key) || key in SIGNS || isClear(key);

/** Null for a key that does nothing here. */
export function rowTyped(key: string, { scoring }: Assessment, { takes }: Column, cell: CellShown): RowTyped | null {
  if (takes === 'nothing') return isScoring(key) ? { tip: RUBRIC_WORDS } : null;
  if (scoring === 'dibels') return isScoring(key) ? { tip: BENCHMARK_WORDS } : null;
  const typed = typedOn(key, scoring);
  if (typed && hasStatus(cell))
    return { tip: `${statusWords(cell)}. Take it off in Scores, in the cell menu, to score this work.` };
  return typed;
}

/** Edit Score, from the cell's menu: points open their box on the score, and other work says what to press. */
export function rowEdited(assessment: Assessment, column: Column, cell: CellShown): Typed {
  const typed = rowTyped('1', assessment, column, cell); // a key all work is scored with
  if (typed && 'tip' in typed) return typed;
  if (assessment.scoring === 'points') return { opensWith: boxStart(cell) };
  return { tip: assessment.scoring === 'complete' ? 'Type C for Complete or I for Incomplete.' : LEVEL_WORDS };
}
