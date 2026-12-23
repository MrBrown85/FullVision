import { expect, it } from 'vitest';
import type { GraderFocus } from '../model/keys.ts';
import { graderKeyDoes } from '../model/keys.ts';

const does = (key: string, focus: GraderFocus, isTyped = false) =>
  graderKeyDoes(key, focus, isTyped, false, false).does;

it('changes student on ← and →, but not while typing, in a checklist or under a question (T1, T2)', () => {
  for (const focus of ['page', 'card', 'score'] as const) {
    expect(does('ArrowLeft', focus)).toBe('previous');
    expect(does('ArrowRight', focus)).toBe('next');
  }
  for (const focus of ['comment', 'number', 'check', 'question'] as const)
    expect(does('ArrowRight', focus)).toBe('nothing');
  expect(does('ArrowRight', 'score', true)).toBe('nothing');
  expect(graderKeyDoes('ArrowRight', 'page', false, true, false).does).toBe('nothing');
  expect(graderKeyDoes('ArrowRight', 'page', false, false, true).does).toBe('nothing');
});

it('saves and goes on with Return in the Score box, and nowhere else (T3)', () => {
  expect(does('Enter', 'score', true)).toBe('saveNext');
  expect(does('Enter', 'comment', true)).toBe('nothing');
  expect(graderKeyDoes('Enter', 'score', true, false, true).does).toBe('saveNext');
});

it('undoes on ⌘Z and does again on ⇧⌘Z, but leaves both to a box being typed in (U3)', () => {
  const undoes = (focus: GraderFocus, isTyped: boolean, hasShift = false) =>
    graderKeyDoes(hasShift ? 'Z' : 'z', focus, isTyped, hasShift, true).does;
  for (const focus of ['page', 'card', 'check', 'score', 'number'] as const) {
    expect(undoes(focus, false)).toBe('undo');
    expect(undoes(focus, false, true)).toBe('redo');
  }
  for (const focus of ['score', 'number', 'comment'] as const) expect(undoes(focus, true)).toBe('nothing');
  expect(undoes('comment', false)).toBe('nothing');
  expect(undoes('question', false)).toBe('nothing');
  expect(does('z', 'card')).toBe('nothing');
});

it('puts the saved score back on Escape, then closes, and keeps a comment’s words (T4, T9, T10)', () => {
  expect(does('Escape', 'score', true)).toBe('putBack');
  expect(does('Escape', 'score')).toBe('close');
  expect(does('Escape', 'comment', true)).toBe('leave');
  expect(does('Escape', 'page')).toBe('close');
  expect(does('Escape', 'question')).toBe('nothing');
});

it('scores the card in focus with a digit, + and −, and goes from card to card on ↑ and ↓ (T5, T6, T7)', () => {
  expect(graderKeyDoes('3', 'card', false, false, false)).toEqual({ does: 'level', level: 3, sign: 0 });
  expect(graderKeyDoes('+', 'card', false, true, false)).toEqual({ does: 'plusMinus', level: 0, sign: 1 });
  expect(graderKeyDoes('-', 'card', false, false, false)).toMatchObject({ does: 'plusMinus', sign: -1 });
  expect(does('ArrowDown', 'card')).toBe('cardBelow');
  expect(does('ArrowUp', 'card')).toBe('cardAbove');
  expect(does('3', 'score')).toBe('nothing');
  expect(does('7', 'card')).toBe('nothing');
});
