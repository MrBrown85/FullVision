import { expect, it } from 'vitest';
import { sideNow } from '../web/useSide.ts';

const opened = (isBeside: boolean, mayChange = false) => ({ key: 'ana', isBeside, mayChange });

it('keeps the halves it opened with when the list of work comes, until another grade', () => {
  expect(sideNow(opened(true), 'ana', false).isBeside).toBe(true);
  expect(sideNow(opened(false), 'ana', true).isBeside).toBe(false);
  expect(sideNow(opened(true), 'ben', false).isBeside).toBe(false);
  expect(sideNow(opened(false), 'ben', true).isBeside).toBe(true);
});

it('makes room once for work that Try Again found', () => {
  // Still looking: nothing to make room for.
  expect(sideNow(opened(false, true), 'ana', false)).toEqual(opened(false, true));
  expect(sideNow(opened(false, true), 'ana', true)).toEqual(opened(true));
});
