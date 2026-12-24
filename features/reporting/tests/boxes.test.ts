import { beforeAll, expect, it } from 'vitest';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { boxView, isFound, settledFact } from '../model/boxes.ts';
import { sheetOf } from '../model/lines.ts';
import { typedRow } from '../model/rows.ts';
import { sentenceFor } from '../model/say.ts';
import { madeDesk, madeFacts, madePiece } from './made.ts';

beforeAll(loadCommentEngine);

it('Best Piece lists the highest marks first, each with its own percent in a Letter class (G5 G11)', () => {
  const work = [madePiece('a', 'Quiz', 2), madePiece('b', 'Essay', 4), madePiece('c', 'Map', 3)];
  const box = boxView(sheetOf(madeDesk({ facts: { work } })), 'best');
  expect(box.facts.map(({ name, value }) => [name, value])).toEqual([
    ['Essay', '100%'],
    ['Map', '75%'],
    ['Quiz', '50%'],
  ]);
  expect(box.head).toBe('Essay');
});

it('puts a fact with a sentence first, under In the Comment, and opens a box with something to settle (E9 E18)', () => {
  const desk = madeDesk();
  const row = sentenceFor(desk, { box: 'next', fact: 'comp:sig' }, {});
  if (!row) throw new Error('The bank has no next step.');
  const box = boxView(sheetOf({ ...desk, rows: [row] }), 'next');
  expect([box.said, box.isGrouped, box.mustOpen, box.facts[0]?.id]).toEqual([1, true, false, 'comp:sig']);
  const old = { ...typedRow('Old.', { box: 'next' }), isEdited: false, isEarlier: true };
  expect(boxView(sheetOf({ ...desk, rows: [old] }), 'next').mustOpen).toBe(true);
});

it('says so when the bank has nothing for a skill (E15)', () => {
  const [skill] = madeFacts().comps;
  if (!skill) return;
  const desk = madeDesk({ facts: { comps: [{ ...skill, name: 'Zzyzx' }] } });
  const [fact] = boxView(sheetOf(desk), 'strength').facts;
  expect(fact && settledFact(sheetOf(desk), fact)).toMatchObject({ say: null, isWanting: true });
});

it('finds a fact by its name, or by a sentence of it (E10)', () => {
  const lines = sheetOf(madeDesk({ rows: [typedRow('She sings.')] })).lines;
  expect(isFound('SINGS', { name: 'Voice', quote: '', lines })).toBe(true);
  expect(isFound('dances', { name: 'Voice', quote: '', lines })).toBe(false);
});
