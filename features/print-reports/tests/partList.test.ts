import { expect, it } from 'vitest';
import { PARTS } from '../model/partList.ts';

it('no setup has a choice a teacher could rate a Core Competency with (U12)', () => {
  const words = JSON.stringify(PARTS['self-assessment']);
  expect(words).toContain('Student’s Words');
  expect(words).not.toMatch(/level|rating/i);
});
