import { expect, it } from 'vitest';
import { dueDay } from '../model/recent.ts';

it('says a due day as the class has it, whatever the computer’s time zone (P1)', () => {
  expect(dueDay('2026-12-04')).toBe('Fri, Dec 4');
});
