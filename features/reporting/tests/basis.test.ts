import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { readSavedComment } from '../../../data-api/commentSaved.ts';
import { approve, generate, writeSentence } from '../model/act.ts';
import { putFromBank, readBank } from '../model/bank.ts';
import { basisSwitch, chooseBasis, requiredIn } from '../model/basis.ts';
import type { Desk } from '../model/desk.ts';
import { readDesk } from '../model/desk.ts';
import { recoverRows } from '../model/recover.ts';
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

it('a sentence written or picked for a Required part is that part, on another visit too (N11 N40)', () => {
  moveFacts(FEW);
  chooseBasis(desk(), 'ie');
  const wanting = () =>
    (['grade', 'next'] as const).flatMap(box =>
      requiredIn(desk(), box).flatMap(part => (part.canWrite ? part.name : [])),
    );
  /** The parts, read back from what was saved, as after a reload. */
  const reread = () => {
    const { words, context, saved } = desk();
    return recoverRows(words, context, saved.record)
      .map(({ step }) => step)
      .sort((a, b) => String(a).localeCompare(String(b)));
  };
  writeSentence(desk(), 'next', 'She will redo the poster.', 'iePlan');
  expect(reread()).toEqual(['iePlan']);
  const { cases } = readBank(desk(), { part: 'strengths', isAll: true, search: '' }, '');
  const lines = cases.flatMap(each => each.lines);
  const [fits, doesNot] = [lines.find(line => line.fits), lines.find(line => !line.fits)];
  if (!fits || !doesNot) throw new Error('The bank has no two sentences to try.');
  putFromBank(desk(), fits, null, 'ieProblem');
  putFromBank(desk(), doesNot, null, 'ieMeeting');
  expect(wanting()).toEqual(['Grade']);
  expect(reread()).toEqual(['ieMeeting', 'iePlan', 'ieProblem']);
  // The part is filled, so the next sentence picked is only itself.
  putFromBank(desk(), { ...fits, id: doesNot.id, fits: true }, null, 'ieProblem');
  expect(desk().rows.filter(({ step }) => step === 'ieProblem')).toHaveLength(1);
});
