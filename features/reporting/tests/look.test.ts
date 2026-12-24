import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { approve, generate, removeSentence, writeSentence } from '../model/act.ts';
import type { Desk } from '../model/desk.ts';
import { readDesk } from '../model/desk.ts';
import { isLookDue, lookOf, workOutLook } from '../model/look.ts';
import { madeFacts, PLACE } from './made.ts';
import { begin, moveFacts, saveCommentChange } from './stand.ts';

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

function look(): string {
  if (isLookDue(PLACE)) workOutLook(PLACE);
  return lookOf(PLACE);
}

it('gives the one most pressing reason (D3 D4 D7)', () => {
  expect(look()).toBe('');
  generate(desk());
  expect(look()).toBe('');
  approve(PLACE);
  moveFacts({ grade: { ...madeFacts().grade, letter: 'C', pct: 62 }, letter: 'C' });
  expect(look()).toBe('Sentence Out of Date');
  saveCommentChange(PLACE, { basis: 'ie' });
  expect(look()).toBe('IE Needs a Date');
});

it('No Next Step goes once the comment is approved, and is never said of one typed by hand (D7)', () => {
  generate(desk());
  for (const step of ['nextStep', 'home']) {
    const at = desk().rows.findIndex(row => row.step === step);
    if (at >= 0) removeSentence(desk(), at);
  }
  expect(look()).toBe('No Next Step');
  approve(PLACE);
  expect(look()).toBe('');
  saveCommentChange(PLACE, { words: 'She sings.', record: { teacher_text: ['She sings.'] } });
  expect(look()).toBe('');
});

it('an IE comment’s plan is its next step, and the plan alone: without one it is flagged (D7)', () => {
  saveCommentChange(PLACE, { basis: 'ie', deadline: '2027-01-15' });
  generate(desk());
  const drop = (step: string) => {
    const at = desk().rows.findIndex(row => row.step === step);
    if (at >= 0) removeSentence(desk(), at);
  };
  if (!desk().rows.some(({ step }) => step === 'iePlan')) writeSentence(desk(), 'next', 'He will redo it.', 'iePlan');
  expect(desk().rows.map(({ step }) => step)).not.toContain('nextStep');
  expect(look()).toBe('');
  for (const step of ['ieDeadline', 'ieMeeting']) drop(step);
  expect(look()).toBe('');
  drop('iePlan');
  writeSentence(desk(), 'next', 'Please contact me.', 'ieMeeting');
  expect(look()).toBe('No Next Step');
  // A letter grade again, a plan left over is no next step.
  writeSentence(desk(), 'next', 'He will redo it.', 'iePlan');
  saveCommentChange(PLACE, { basis: 'grade' });
  expect(look()).toBe('No Next Step');
});
