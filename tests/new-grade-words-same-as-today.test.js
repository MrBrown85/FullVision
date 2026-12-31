/**
 * What a level or a percent reads as, from the new grade code (layer/grades/) and from today's (shared/calc.ts), on the
 * lines where a word turns: 2.44 is Developing and 2.45 Proficient. Report comments, Class Settings and the phone say
 * these. Neither may move while the other stands.
 */
import './setup.js';
import { expect, it } from 'vitest';
import * as calc from '../shared/calc.ts';
import { isProficient, isProficientPercent, isUnderPass, levelRead, nextLetter } from '../layer/grades/scale.ts';
import { percentText, tenthsOf, wordOf } from '../layer/grades/words.ts';

const NAMES = ['', 'Emerging', 'Developing', 'Proficient', 'Extending'];
/** Every hundredth, each average of four steps, and a hair either side, as a computer's sums come out. */
const STEPS = [1, 4 / 3, 5 / 3, 2, 7 / 3, 8 / 3, 3, 10 / 3, 11 / 3, 4];
const LEVELS = [
  ...Array.from({ length: 401 }, (_, at) => at / 100),
  ...STEPS.flatMap(a => STEPS.flatMap(b => STEPS.map(c => (a + b + b + c) / 4))),
].flatMap(level => [level, level - 4e-16, level + 4e-16]);
/** Each whole score out of each total up to 60, and past full marks. */
const PERCENTS = Array.from({ length: 60 }, (_, at) => at + 1).flatMap(outOf =>
  Array.from({ length: outOf + 5 }, (_, points) => (points / outOf) * 100),
);

it('reads a level as today, at every line between two words', () => {
  for (const level of LEVELS) {
    const read = calc.roundLevel(level);
    expect([level, levelRead(level), isProficient(level)]).toEqual([level, Math.max(0, Math.min(4, read)), read >= 3]);
    expect([level, wordOf(level)]).toEqual([level, level > 0 ? NAMES[Math.max(1, Math.min(4, read))] : '']);
    expect([level, tenthsOf(level)]).toEqual([level, Math.round(calc.printedLevel(level) * 10)]);
  }
  expect([2.44, 2.45, 3.44, 3.47].map(wordOf)).toEqual(['Developing', 'Proficient', 'Proficient', 'Extending']);
});

it('reads a percent as today: its letter, the next one up, and whether it is Proficient', () => {
  for (const percent of PERCENTS) {
    const letter = calc.percentageToLetter(percent);
    expect([percent, isUnderPass(percent), isProficientPercent(percent)]).toEqual([
      percent,
      letter === 'F',
      ['A', 'B'].includes(letter),
    ]);
    expect([percent, percentText(percent)]).toEqual([percent, `${calc.wholePercent(percent)}%`]);
    // A comment is told the percent as the class shows it.
    for (const shown of [calc.wholePercent(percent), Math.round(percent * 10) / 10])
      expect([shown, nextLetter(shown)]).toEqual([shown, calc.nextLetterBand(shown)]);
  }
  expect([49.9, 50, 72.9, 73, 86].map(percent => nextLetter(percent)?.letter)).toEqual([
    'C-',
    'C',
    'B',
    'A',
    undefined,
  ]);
});
