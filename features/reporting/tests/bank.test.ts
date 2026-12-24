import { beforeAll, expect, it } from 'vitest';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { gapAt, partNear, readBank, whereItGoes } from '../model/bank.ts';
import { typedRow } from '../model/rows.ts';
import { madeDesk } from './made.ts';

beforeAll(loadCommentEngine);
const ask = { part: 'grade', isAll: true, search: '' } as const;

it('a grade sentence under another grade’s case reads with that grade, and doesn’t fit (L33 L5)', () => {
  const { cases, fit, all } = readBank(madeDesk(), ask, '');
  expect(cases[0]).toMatchObject({ id: 'w:B', isOwn: true });
  expect(cases[0]?.lines.some(({ fits }) => fits)).toBe(true);
  const c = cases.find(({ id }) => id === 'w:C');
  expect(c?.lines.length).toBeGreaterThan(0);
  expect(c?.lines.some(({ fits, text }) => fits || /\bB\b/.test(text))).toBe(false);
  expect(fit).toBeLessThan(all);
});

it('Work Habits shows all 24 cases, empty ones too, and lists nothing twice (L6 L38)', () => {
  const { cases } = readBank(madeDesk(), { ...ask, part: 'habits' }, '');
  expect(cases.filter(({ id }) => id.startsWith('cell:'))).toHaveLength(24);
  const texts = cases.flatMap(({ lines }) => lines.map(({ text }) => text));
  expect(new Set(texts).size).toBe(texts.length);
});

it('says where a sentence goes, after the one last clicked (L1 L2 L39)', () => {
  const rows = ['She sings very well in the choir.', 'She draws.'].map(text => typedRow(text, { step: 'overall' }));
  expect([gapAt(rows, 0), gapAt(rows, 10), gapAt(rows, 40), gapAt(rows, 99)]).toEqual([0, 1, 2, 2]);
  expect([0, 1, 2].map(gap => whereItGoes(rows, gap))).toEqual([
    'Goes at the start of the comment.',
    'Goes after “She sings very well in the…”.',
    'Goes at the end of the comment.',
  ]);
  expect([partNear(rows, 1, null), partNear(rows, 1, 'missing'), partNear([], 0, null)]).toEqual([
    'strengths',
    'notHandedIn',
    'grade',
  ]);
});
