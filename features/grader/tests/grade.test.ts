import { expect, it } from 'vitest';
import { gradeOf } from '../model/grade.ts';
import { cell, madeMark } from './made.ts';

const given = { readGiven: () => ({ kind: 'level', words: 'Proficient (3.0)', level: 3 }) as const };

it('says the status first, with the grade under it (M3)', () => {
  expect(gradeOf(cell, madeMark({ status: 'excused' }), given)).toEqual({
    words: 'Excused · Proficient (3.0)',
    tone: 'muted',
    level: 0,
  });
  expect(gradeOf(cell, madeMark({ status: 'late' }), given).words).toBe('Proficient (3.0)');
  expect(gradeOf(cell, madeMark(), { readGiven: () => null }).words).toBe('Not Graded');
});
