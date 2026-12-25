import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type { Facts } from '../../../data-api/commentEngine.ts';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { readSavedComment } from '../../../data-api/commentSaved.ts';
import { toStudentId } from '../../../data-api/ids.ts';
import { generate, removeSentence } from '../model/act.ts';
import { putFromBank, readBank } from '../model/bank.ts';
import { pickForStudent, putSupport, saveForClass, supportMenu } from '../model/classLines.ts';
import type { Desk } from '../model/desk.ts';
import { readDesk } from '../model/desk.ts';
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

const lines = (more: Partial<Facts['classLines']>) => ({ classLines: { ...madeFacts().classLines, ...more } });
const REVISE = { id: 'mine', text: 'I will set time aside to revise.', own: true, on: true, fits: [] };
vi.mock(import('../../../data-api/classLines.ts'), async load => ({
  ...(await load()),
  saveClosing: vi.fn((_class: string, closing: string) => {
    moveFacts(lines({ closing }));
    return true;
  }),
  pickLine: vi.fn((_class: string, _kind: string, _student: string, _report: number, pick: string) => {
    moveFacts(lines({ closing: 'Come by.', support: [REVISE], pick }));
    return true;
  }),
}));

beforeAll(loadCommentEngine);
beforeEach(() => begin(lines({ closing: 'Come by.' })));

function desk(): Desk {
  const now = readDesk(PLACE);
  if (!now) throw new Error('There is no desk.');
  return now;
}

it('a new closing sentence goes in every comment not approved, and in no approved one (J15)', () => {
  generate(desk());
  const [ben, cy] = ['ben', 'cy'].map(id => ({ ...PLACE, studentId: toStudentId(id) }));
  if (!ben || !cy) return;
  saveCommentChange(ben, { words: 'Ben sings. Come by.' });
  saveCommentChange(cy, { words: 'Cy sings. Come by.', approvedAt: '2026-12-01' });
  saveForClass(desk(), 'closing', 'Write to me.');
  expect(readSavedComment(PLACE).words).toMatch(/Write to me\.$/);
  expect(readSavedComment(ben).words).toBe('Ben sings. Write to me.');
  expect(readSavedComment(cy)).toMatchObject({ words: 'Cy sings. Come by.', approvedAt: '2026-12-01' });
});

it('promises only help the teacher ticked, and a line picked for one goes in at its place (J8 J13)', () => {
  expect(supportMenu(desk()).choices.some(({ isOn, isUsed }) => isOn || isUsed)).toBe(false);
  generate(desk());
  pickForStudent(desk(), 'support', 'mine');
  const steps = desk().rows.map(({ step }) => step);
  expect(steps.indexOf('support')).toBeLessThan(steps.indexOf('closer'));
  expect(readSavedComment(PLACE).words).toContain(REVISE.text);
  pickForStudent(desk(), 'support', 'none');
  expect(readSavedComment(PLACE).words).not.toContain(REVISE.text);
});

it('Use puts the closing sentence, or the support line, back in a comment it was taken out of (L41 L42)', () => {
  generate(desk());
  pickForStudent(desk(), 'support', 'mine');
  for (const step of ['support', 'closer'])
    removeSentence(
      desk(),
      desk().rows.findIndex(row => row.step === step),
    );
  expect(readSavedComment(PLACE).words).not.toMatch(/Come by|revise/i);
  putSupport(desk(), 'mine', REVISE.text);
  expect(readSavedComment(PLACE).words).toContain(REVISE.text);
  const closing = () => readBank(desk(), { part: 'closing', isAll: false, search: '' }, '').cases[0]?.lines[0];
  const line = closing();
  if (!line) throw new Error('The bank has no closing sentence.');
  putFromBank(desk(), line, null);
  expect(readSavedComment(PLACE).words).toMatch(/Come by\.$/);
  expect(closing()?.isIn).toBe(true);
});
