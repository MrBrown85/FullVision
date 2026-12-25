import { expect, it } from 'vitest';
import type { OwnKind } from '../../../data-api/reflectQuestions.ts';
import type { DraftCard } from '../model/builder.ts';
import { blankCard, changeKind, draftProblems, dropCard, movedSaid, startDraft, stepCard } from '../model/builder.ts';

const card = (words: string, kind: OwnKind = 'text'): DraftCard => ({ ...blankCard(kind), words, key: words });
const cards = [card('a'), card('H1', 'section'), card('b'), card('c'), card('H2', 'section'), card('d')];
const words = (list: readonly DraftCard[]) => list.map(each => each.words).join(' ');

it('moves a heading with its questions, and never into another’s (M7)', () => {
  expect(words(stepCard(cards, 4, -1))).toBe('a H2 d H1 b c');
  expect(words(dropCard(cards, 1, 6))).toBe('a H2 d H1 b c');
  expect(dropCard(cards, 4, 3)).toBe(cards);
  expect(words(stepCard(cards, 3, 1))).toBe('a H1 b H2 c d');
  expect(movedSaid(stepCard(cards, 3, 1), 'c')).toBe('Moved to question 3, under H2.');
});

it('makes a saved question of another kind a new one, and the old one again when changed back (M18)', () => {
  const saved = { ...card('b'), id: 'q1', saved: { id: 'q1', kind: 'text' } };
  expect(changeKind(saved, 'rating').id).toBe('');
  expect(changeKind(changeKind(saved, 'rating'), 'text').id).toBe('q1');
});

it('says what stops a save, but not a closing date it already had (M16, M23)', () => {
  const draft = { ...startDraft(null), title: 'T', closes: '2026-10-01', wasClosing: '2026-10-01' };
  const twice = { ...card('Pick', 'choice'), choices: ['Yes', 'yes '] };
  const found = draftProblems({ ...draft, cards: [twice] }, '2026-11-01');
  expect([found?.closes, found?.cards.get('Pick')]).toEqual(['', 'Two options say the same thing.']);
  expect(draftProblems({ ...draft, wasClosing: '', cards: [card('ok')] }, '2026-11-01')?.closes).not.toBe('');
});
