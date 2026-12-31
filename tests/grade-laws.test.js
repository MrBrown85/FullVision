/**
 * Every grade on made-up classes: all six methods with any cutoffs, Counts As, weights, Factors and dates, mixed. Each class
 * is graded again by a second grader, and each has to keep the rules that always hold (helpers/grade-laws.js). To run more,
 * or other classes: LAWS_CLASSES=100000 LAWS_FROM=5000000 npx vitest run tests/grade-laws.test.js
 */
import { expect, it } from 'vitest';
import { broken } from './helpers/grade-laws.js';
import { dice } from './helpers/odd-graded-class.js';

const { LAWS_CLASSES = 2000, LAWS_FROM = 1 } = process.env;

it('no made-up class breaks a rule, and a second grader gives it the same grades', { timeout: 3_600_000 }, () => {
  for (let i = Number(LAWS_FROM), end = i + Number(LAWS_CLASSES); i < end; i++) {
    const found = broken(dice(Math.imul(i ^ (i >>> 15), 2654435761) >>> 0));
    if (found.length) expect(found, `class ${i}`).toEqual([]);
  }
});
