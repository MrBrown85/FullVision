import { expect, it } from 'vitest';
import type { Revision } from '../../../data-api/revisions.ts';
import { reviseChoices, revisingWords, revisionOf, wasOn } from '../model/revision.ts';
import { cell, madeMarking, ROW } from './made.ts';

const made = (more: Partial<Revision> = {}): Revision => ({
  stands: 'in',
  reviseBy: '',
  asked: 'Add your data.',
  note: 'Done.',
  day: 'Nov 9',
  daysEarly: 1,
  firstDay: 'Oct 30',
  rows: [{ rowId: ROW, name: 'Ideas', before: 'Developing +', beforeKey: 2, after: '', isToPick: true }],
  result: null,
  ...more,
});

it('says when it came against Revise By, what was asked, and the note (R11)', () => {
  expect(revisionOf(made(), 'Leo')).toMatchObject({
    title: 'Revision, Sent Nov 9 (a day early)',
    noteBy: 'Leo’s note:',
  });
  const title = (daysEarly: number | null) => revisionOf(made({ daysEarly }), 'Leo')?.title;
  expect([title(0), title(-3), title(null)]).toEqual([
    'Revision, Sent Nov 9 (on the day)',
    'Revision, Sent Nov 9 (3 days late)',
    'Revision, Sent Nov 9',
  ]);
  expect(revisionOf(made({ stands: 'open' }), 'Leo')).toBe(null);
});

it('says what each criterion was, and which to pick again (R12)', () => {
  expect(wasOn(made(), ROW)).toMatchObject({ words: 'Was Developing + on the Oct 30 version', isToPick: true });
  expect(wasOn(made({ firstDay: '' }), ROW)?.words).toBe('Was Developing + on the first version');
  expect(wasOn(null, ROW)).toBe(null);
});

it('compares the two once the new one is graded (R14)', () => {
  const same = { rowId: ROW, name: 'Ideas', before: 'Proficient', beforeKey: 3, after: 'Proficient', isToPick: false };
  const result = { before: '2.5', after: '', isDraft: true };
  expect(revisionOf(made({ stands: 'grading', rows: [same], result }), 'Leo')).toMatchObject({
    rows: [{ name: 'Ideas', before: 'No change', after: 'Proficient' }],
    result: { before: '2.5', after: '—', isDraft: true },
  });
});

it('asks which part only on a rubric with two or more criteria (R3)', () => {
  const [row] = madeMarking().rows;
  const two = madeMarking({ rows: row ? [row, row] : [] });
  expect(reviseChoices(cell, () => two).map(({ name }) => name)).toEqual([
    'The Whole Assignment',
    'Ideas only',
    'Ideas only',
  ]);
  expect(reviseChoices(cell, () => madeMarking())).toEqual([]);
  expect(revisingWords(null)).toBe('Returned for Revision');
});
