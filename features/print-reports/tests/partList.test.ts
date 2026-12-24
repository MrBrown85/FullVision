import { expect, it } from 'vitest';
import { PART_ORDER, PARTS, SETUPS } from '../model/partList.ts';

it('no setup has a choice a teacher could rate a Core Competency with (U12)', () => {
  const words = JSON.stringify(PARTS['self-assessment']);
  expect(words).toContain('Student’s Words');
  expect(words).not.toMatch(/level|rating/i);
});

it('every setup starts with the letterhead, and has only parts there are', () => {
  for (const { parts } of SETUPS) {
    expect(parts[0]).toBe('header');
    expect(parts.every(key => PART_ORDER.includes(key))).toBe(true);
  }
});
