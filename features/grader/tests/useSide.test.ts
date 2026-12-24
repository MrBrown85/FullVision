import { expect, it } from 'vitest';
import type { Side } from '../web/useSide.ts';
import { sideNow } from '../web/useSide.ts';

const opened = (isBeside: boolean, tryAgain: Side['tryAgain'] = 'none') => ({
  key: 'ana',
  isBeside,
  wasBeside: isBeside,
  tryAgain,
});

it('keeps the halves it opened with when the list of work comes, until another grade', () => {
  expect(sideNow(opened(true), 'ana', false).isBeside).toBe(true);
  expect(sideNow(opened(false), 'ana', true).isBeside).toBe(false);
  expect(sideNow(opened(true), 'ben', false).isBeside).toBe(false);
  expect(sideNow(opened(false), 'ben', true).isBeside).toBe(true);
});

it('makes room for work that Try Again brings, and not for work that comes after its answer', () => {
  // Still looking.
  expect(sideNow(opened(false, 'asked'), 'ana', false)).toEqual(opened(false, 'asked'));
  expect(sideNow(opened(false, 'asked'), 'ana', true)).toEqual(opened(true));
  // The answer and its work can come at once.
  expect(sideNow(opened(false, 'answered'), 'ana', true)).toEqual(opened(true));
  const nothing = sideNow(opened(false, 'answered'), 'ana', false);
  expect(nothing).toEqual(opened(false));
  expect(sideNow(nothing, 'ana', true).isBeside).toBe(false);
});

it('remembers that work had its half, for the next student with none', () => {
  const next = sideNow(opened(true), 'ben', false);
  expect(next).toEqual({ ...opened(false), key: 'ben', wasBeside: true });
  expect(sideNow(next, 'cy', false).wasBeside).toBe(true);
  expect(sideNow(opened(false), 'ben', false).wasBeside).toBe(false);
});
