import { expect, it } from 'vitest';
import { counted, shortDay } from '../model/words.ts';

it('says a day as it is written, whatever zone the computer is in', () => {
  expect([shortDay('2026-10-01'), shortDay('')]).toEqual(['Oct 1', '']);
  expect([counted(1, 'score'), counted(2, 'competency', 'competencies')]).toEqual(['1 score', '2 competencies']);
});
