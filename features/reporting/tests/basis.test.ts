import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { readSavedComment } from '../../../data-api/commentSaved.ts';
import { approve, generate } from '../model/act.ts';
import { basisSwitch, chooseBasis, requiredIn } from '../model/basis.ts';
import type { Desk } from '../model/desk.ts';
import { readDesk } from '../model/desk.ts';
import { madeFacts, PLACE } from './made.ts';
import { begin, moveFacts } from './stand.ts';

vi.mock(import('../../../data-api/commentSaved.ts'), async load => ({
  ...(await load()),
  ...(await import('./stand.ts')).savedDoor,
}));
vi.mock(import('../../../data-api/commentFacts.ts'), async load => ({
  ...(await load()),
  ...(await import('./stand.ts')).factsDoor,
}));

beforeAll(loadCommentEngine);
beforeEach(() => begin());

function desk(): Desk {
  const now = readDesk(PLACE);
  if (!now) throw new Error('There is no desk.');
  return now;
}

const { grade } = madeFacts();
const FEW = { grade: { ...grade, ieAllowed: true, marked: { mine: 3, all: 8 } } };

it('offers IE only when little is marked, goals only to a student with that support, and nothing in Proficiency (N1 N2)', () => {
  expect(basisSwitch(desk())).toBeNull();
  moveFacts(FEW);
  expect(basisSwitch(desk())?.choices.map(({ id }) => id)).toEqual(['grade', 'ie']);
  expect(basisSwitch(desk())?.why[0]).toMatch(/^Only 3 of 8 assignments are marked\./);
  moveFacts({ grade: { ...grade, ell: true } });
  expect(basisSwitch(desk())?.choices.map(({ id }) => id)).toEqual(['grade', 'language_goals']);
  moveFacts({ grade: { ...FEW.grade, mode: 'proficiency', ell: true } });
  expect(basisSwitch(desk())).toBeNull();
});

it('IE with no day takes the approval off, and can’t be approved (N4 N5 M4)', () => {
  moveFacts(FEW);
  generate(desk());
  approve(PLACE);
  expect(chooseBasis(desk(), 'ie')).toBe(true);
  expect(readSavedComment(PLACE)).toMatchObject({ basis: 'ie', approvedAt: '' });
  expect(basisSwitch(desk())?.isWaiting).toBe(true);
  expect(approve(PLACE)).toBe('deadline');
});

it('an IE comment written by hand is asked for each part it lacks (N10 N11)', () => {
  moveFacts(FEW);
  chooseBasis(desk(), 'ie');
  const parts = [...requiredIn(desk(), 'grade'), ...requiredIn(desk(), 'next')];
  expect(parts.map(({ name, canWrite }) => [name, canWrite])).toEqual([
    ['Grade', true],
    ['Problem', true],
    ['Plan', true],
    ['Deadline', false],
    ['Meeting', true],
  ]);
});
