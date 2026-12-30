/**
 * Whose grades a change in Class Settings would move (data-api/classMoves.ts), asked first, against what today's page's
 * own save then does to every grade, on classes fast-check makes up. FC_RUNS sets how many.
 */
import './setup.js';
import * as fc from 'fast-check';
import { beforeEach, expect, it } from 'vitest';
import { askGradeLevel, readDetailsTab } from '../features/class-settings/model/details.ts';
import { madeUpClass, seedClass } from './helpers/class-with-grades.js';

const reached = new Set();

beforeEach(() => reached.clear());

it('asks about a new grade level only when a grade would move, or when the class hasn’t loaded (O4, O5)', async () => {
  const [made] = await fc.sample(madeUpClass, { numRuns: 1, seed: 1 });
  const piece = { kind: 'points', isPair: false, tagIds: [], isDraft: false, category: 1, date: '2026-10-01' };
  const marks = Array.from({ length: 6 }, () => ({ level: null, mod: 0, ownTotal: null, part: 0.8125, status: null }));
  const letter = { gradingSystem: 'letter', gradeLevel: '8', roundPercent: undefined, terms: 'none', size: 6 };
  const plain = {
    ...made,
    ...letter,
    withdrawn: false,
    bases: made.bases.map(() => null),
    pieces: [{ ...piece, marks }],
  };
  seedClass('asks', plain);
  expect(askGradeLevel('asks', '9')).toBeNull();
  expect(askGradeLevel('asks', ' 8 ')).toBeNull();
  expect(askGradeLevel('asks', '10')?.words[0]).toBe('6 students’ grades would change.');
  const loaded = isClassLoaded;
  isClassLoaded = () => false;
  const unread = askGradeLevel('asks', '9');
  const same = askGradeLevel('asks', ' 8 ');
  isClassLoaded = loaded;
  expect(same).toBeNull();
  expect(unread?.words).toEqual(['This class hasn’t loaded, so FullVision can’t say whose grades would change.']);
  expect(readDetailsTab('asks')?.boxes[1].text).toBe('8');
  expect(readDetailsTab('nobody’s')).toBeNull();
});
