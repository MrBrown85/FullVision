/**
 * What a level or a percent reads as, from the new grade code (layer/grades/) and from today's (shared/calc.ts), on the
 * lines where a word turns: 2.44 is Developing and 2.45 Proficient. Report comments, Class Settings and the phone say
 * these. Neither may move while the other stands.
 */
import './setup.js';
import { expect, it } from 'vitest';
import { dice } from './helpers/odd-graded-class.js';
import * as calc from '../shared/calc.ts';
import * as constants from '../shared/constants.ts';
import { levelAt, letterAt, stepPercents, stored, toScale } from '../data-api/percentScale.ts';
import { competenciesScored } from '../layer/grades/graded-class.ts';
import {
  isProficient,
  isProficientPercent,
  isUnderPass,
  levelRead,
  nextLetter,
  percentOf,
  scaleFrom,
  THIRD,
} from '../layer/grades/scale.ts';
import { codeRead, percentText, shareText, signText, tenthsOf, wordOf } from '../layer/grades/words.ts';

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
    expect([level, codeRead(level)]).toEqual([level, calc.levelCode(level)]);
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

const STEP_KEYS = ['1', '1+', '2-', '2', '2+', '3-', '3', '3+', '4-', '4'];
/** A scale as one may be kept: as text, past 100, with a + or − left out, its starts in any order. */
function oddScale(d) {
  const about = low => (d.chance(15) ? String(low + d.below(20)) : d.chance(5) ? 140 : low + d.below(200) / 10);
  const has = key => key.length === 1 || d.chance(50);
  const percents = Object.fromEntries(STEP_KEYS.filter(has).map(key => [key, about(STEP_KEYS.indexOf(key) * 9)]));
  const boundaries = [4, 3, 2, 1].map(level => ({ min: level === 1 ? 0 : about(level * 21), proficiency: level }));
  return { boundaries: d.chance(20) ? boundaries.reverse() : boundaries, percents, labels: null };
}

it('reads a class’s own scale as today: every step, and the level and letter at every percent', () => {
  for (let seed = 1; seed <= 400; seed++) {
    const kept = oddScale(dice(seed * 7919));
    const scale = toScale(kept);
    const steps = stepPercents(scale);
    expect([seed, steps]).toEqual([seed, calc.countsAsStepPercents(kept.percents)]);
    const back = stored(scale);
    for (const percent of [
      ...steps,
      ...scale.starts,
      ...scale.starts.map(start => start - 0.1),
      57.99999999999999,
      104,
    ]) {
      expect([seed, percent, levelAt(percent, scale)]).toEqual([seed, percent, calc.pointsToProf(percent, 100, back)]);
      expect([percent, letterAt(percent)]).toEqual([percent, calc.percentageToLetter(percent)]);
    }
  }
});

// docs/decisions/topics/grades.md, "The Scale"
it('shows a step with nothing kept at what grades count it as', () => {
  const kept = { percents: { 1: 45, 2: 63, 4: 100 } };
  expect(stepPercents(toScale(kept))[STEP_KEYS.indexOf('3')]).toBe(75);
  expect(percentOf(3, scaleFrom(kept))).toBe(75);
});

it('says a share of a category, and what a rubric scores, as today', () => {
  const shares = Array.from({ length: 2001 }, (_, at) => at / 2000);
  for (const share of [...shares, 1 / 3, 0.0049999, -1, NaN])
    for (const isRough of [true, false])
      expect([share, shareText(share, isRough)]).toEqual([share, calc.formatShare(share, isRough)]);
  const d = dice(20261230);
  for (let at = 0; at < 300; at++) {
    const ids = () => Array.from({ length: d.below(4) }, () => `t${d.below(5)}`);
    const [rows, competencies] = [Array.from({ length: d.below(5) }, ids), ids()];
    const scored = competenciesScored({ rows: rows.map(own => ({ competencies: own })), competencies });
    expect(scored).toEqual(
      calc.rubricScoredTagIds({ criteria: rows.map(tagIds => ({ tagIds })), tagIds: competencies }),
    );
  }
});

// What the old data layer, the phone and the student page still ask of shared/constants.ts, which has no copy of its own.
it('keeps the scale, the letters, the reading goals and a + or − as they were', () => {
  const { DEFAULT_GRADING_SCALE, BC_LETTER_BANDS, COUNTS_AS_STEPS, BC_LETTER_BAND_PERCENTS, DIBELS_CUTS } = constants;
  const starts = DEFAULT_GRADING_SCALE.boundaries.map(({ min, proficiency }) => `${proficiency} from ${min}`);
  expect(starts).toEqual(['4 from 86', '3 from 73', '2 from 50', '1 from 0']);
  expect(DEFAULT_GRADING_SCALE.percents).toEqual({ 1: 25, 2: 50, 3: 75, 4: 100 });
  const letters = BC_LETTER_BANDS.map(({ label, min, level }) => `${label} ${min} ${level}`);
  expect(letters).toEqual(['A 86 4', 'B 73 3', 'C+ 67 2', 'C 60 2', 'C- 50 1', 'F 0 1']);
  expect(COUNTS_AS_STEPS.map(({ key, at }) => [key, at])).toEqual(STEP_KEYS.map((key, at) => [key, STEPS[at]]));
  const bands = { 1: 45, '1+': 50, '2-': 55, 2: 63, '2+': 67, '3-': 73, 3: 80, '3+': 86, '4-': 92, 4: 100 };
  expect(BC_LETTER_BAND_PERCENTS).toEqual(bands);
  const goals = what => ['boy', 'moy', 'eoy'].map(at => Object.values(DIBELS_CUTS[what][at]).join(' '));
  expect(goals('orf')).toEqual(['142 125 110', '156 131 116', '159 135 121']);
  expect(goals('maze')).toEqual(['24.5 20 16.5', '32 26 19.5', '38 28 24.5']);
  expect([THIRD, signText(1), signText(-1), signText(0)]).toEqual([1 / 3, '+', '−', '']);
  const { scoreModValue, scoreLevelText, normalizeScoreMod } = constants;
  expect([scoreModValue({ score: 3, mod: 1 }), scoreModValue({ score: 4, mod: 1 })]).toEqual([3 + 1 / 3, 4]);
  expect([scoreLevelText(3, 1), scoreLevelText(1, -1), scoreLevelText(5)]).toEqual(['Proficient +', 'Emerging', '']);
  // A rubric's own level past the end keeps its sign (docs/decisions/topics/grades.md, "Rubrics").
  expect([normalizeScoreMod(4, 1), normalizeScoreMod(4, 1, true), normalizeScoreMod('x', 1)]).toEqual([0, 1, 0]);
});
