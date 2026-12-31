/** Class Settings shows each step of the scale at the percent a grade counts it as. */
import './setup.js';
import { expect, it } from 'vitest';
import { stepPercents, toScale } from '../data-api/percentScale.ts';
import { percentOf, scaleFrom } from '../layer/grades/scale.ts';

const STEP_KEYS = ['1', '1+', '2-', '2', '2+', '3-', '3', '3+', '4-', '4'];

// docs/decisions/topics/grades.md, "The Scale"
it('shows a step with nothing kept at what grades count it as', () => {
  const kept = { percents: { 1: 45, 2: 63, 4: 100 } };
  expect(stepPercents(toScale(kept))[STEP_KEYS.indexOf('3')]).toBe(75);
  expect(percentOf(3, scaleFrom(kept))).toBe(75);
});
