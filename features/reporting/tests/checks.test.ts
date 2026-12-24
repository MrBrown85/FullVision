import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type { Facts } from '../../../data-api/commentEngine.ts';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { readSavedComment } from '../../../data-api/commentSaved.ts';
import { approve, generate, keepAsIs, takeNewSentence } from '../model/act.ts';
import { readChecked } from '../model/checks.ts';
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

beforeAll(loadCommentEngine);
beforeEach(() => {
  begin();
  generate(desk());
});

function desk(): Desk {
  const now = readDesk(PLACE);
  if (!now) throw new Error('There is no desk.');
  return now;
}
const C: Partial<Facts> = { grade: { ...madeFacts().grade, letter: 'C', pct: 62 }, letter: 'C' };
const words = () => readSavedComment(PLACE).words;

it('a grade that moved stops the approval, and says what is true now (M3 M4 M13)', () => {
  moveFacts(C);
  const [change] = readChecked(PLACE).changes;
  expect(change).toMatchObject({ kind: 'marks' });
  expect(change?.after).toContain('a C');
  expect(approve(PLACE)).toBe('sentence');
  if (change) takeNewSentence(desk(), change, [change]);
  expect([words().includes('a C'), approve(PLACE)]).toEqual([true, 'approved']);
});

it('an approved comment is never changed by a mark: it is flagged, and keeping it leaves the approval (M8 M10 M11)', () => {
  approve(PLACE);
  const before = words();
  moveFacts(C);
  const [change] = readChecked(PLACE).changes;
  expect([words(), desk().isApproved, change?.before]).toEqual([before, true, desk().rows[0]?.text]);
  if (change) keepAsIs(desk(), change);
  expect([readChecked(PLACE).changes, desk().isApproved, words()]).toEqual([[], true, before]);
});

it('a class line that changed is said, and stops nothing (M4 M22)', () => {
  const line = (closing: string) => ({ classLines: { ...madeFacts().classLines, closing } });
  moveFacts(line('Come by.'));
  generate(desk());
  approve(PLACE);
  moveFacts(line('Write to me.'));
  expect(readChecked(PLACE).changes).toMatchObject([{ kind: 'class', before: 'Come by.', after: 'Write to me.' }]);
  expect(approve(PLACE)).toBe('approved');
});

it('the teacher’s sentence is checked for an old name, never against the marks (M15)', () => {
  saveCommentChange(PLACE, {
    words: 'Noor has a C overall.',
    record: { teacher_text: ['Noor has a C overall.'], name: 'Noor' },
  });
  expect(readChecked(PLACE).changes).toEqual([]);
  saveCommentChange(PLACE, { record: { teacher_text: ['Noor has a C overall.'], name: 'Nora' }, words: 'Nora sings.' });
  expect(readChecked(PLACE).changes).toMatchObject([{ kind: 'name', after: 'Noor sings.' }]);
});

it('an earlier comment’s grade the gradebook doesn’t show stops the approval (M14)', () => {
  saveCommentChange(PLACE, { words: 'Overall, she has a C- this term.', record: { v: 1, sentences: [] } });
  expect(readChecked(PLACE).changes).toMatchObject([{ kind: 'grade', after: 'B · 75%' }]);
  expect(approve(PLACE)).toBe('sentence');
});

it('a sentence saved with one of the bank’s codes in it is offered without it, approved or not', () => {
  const bad = 'Next, Noor can support {his} answer with what {he} [has|have] read.';
  const good = 'Next, Noor can support her answer with what she has read.';
  for (const approvedAt of ['', '2026-12-01']) {
    begin();
    saveCommentChange(PLACE, { words: bad, approvedAt, record: { sentences: [], teacher_text: [] } });
    expect(readChecked(PLACE).changes).toMatchObject([{ before: bad, after: good }]);
    expect(approve(PLACE)).toBe('sentence');
    const now = desk();
    const [change] = readChecked(PLACE).changes;
    if (change) takeNewSentence(now, change, [change]);
    expect(readSavedComment(PLACE)).toMatchObject({ words: good, approvedAt: '' });
  }
});
