import { beforeAll, expect, it } from 'vitest';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { restsOn } from '../model/parts.ts';
import { closeTo, namingPiece, otherWays, sentenceFor } from '../model/say.ts';
import { madeDesk, madeFacts } from './made.ts';

beforeAll(loadCommentEngine);

it('says a true sentence of the skill asked for, the least used first (E14 G13)', () => {
  const desk = madeDesk();
  const said = sentenceFor(desk, { box: 'next', fact: 'comp:evi' }, {});
  if (!said) throw new Error('The bank has no next step for Evidence.');
  expect(restsOn(said, 'comp:evi')).toBe(true);
  expect(said.isPicked).toBe(true);
  expect(sentenceFor(desk, { box: 'next', fact: 'comp:evi' }, { [said.id]: 9 })?.id).not.toBe(said.id);
});

it('offers up to four other ways, and the bank’s own wording of one the teacher changed (F5 F7)', () => {
  const desk = madeDesk({ habits: { completes: 4, ready: 4, others: 4, part: 4, feedback: 4, devices: 4 } });
  const row = sentenceFor(desk, { box: 'grade', fact: '' }, {});
  if (!row) throw new Error('The bank has no grade sentence.');
  const changed = { ...row, text: 'Mine now.', isEdited: true };
  const ways = otherWays({ ...desk, rows: [changed] }, changed, 'grade', {});
  expect(ways.length).toBeLessThanOrEqual(5);
  expect(ways.at(-1)?.row.id).toBe(row.id);
  expect(ways.every(way => /\bB\b|very good/.test(way.row.text))).toBe(true);
});

it('names another piece in the best-piece sentence (G7)', () => {
  const desk = madeDesk();
  const row = sentenceFor(desk, { box: 'best', fact: 'work:w0' }, {});
  if (!row) throw new Error('The bank has no best-piece sentence.');
  expect(row.text).toContain('Research Poster');
  expect(namingPiece({ ...desk, rows: [row] }, row, 'work:w1', {})?.text).toContain('Map Quiz');
});

it('says close to a letter only of one near it, and gives no figure (G3 G4)', () => {
  const pieces = Array.from({ length: 8 }, (_, i) => ({ id: `w${i}`, d: `2026-10-0${i + 1}`, pct: 85 }));
  const near = { ...madeFacts().grade, pct: 85, pieces, termPieces: pieces };
  expect(closeTo(madeDesk())).toBeNull();
  const desk = madeDesk({ facts: { grade: near } });
  expect(closeTo(desk)).toBe('A');
  expect(sentenceFor(desk, { box: 'grade', fact: 'close' }, {})?.text).toBe('She is close to an A.');
});
