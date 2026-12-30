/**
 * Dashboard top bar, slice D1: the Missing and Late line never repeats its
 * number, the "No Change" line is kept but hidden, and BuildFlags.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { beforeEach, describe, expect, it } from 'vitest';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
runInThisContext(appSource(resolve(root, 'shared/build-flags.ts')), { filename: 'shared/build-flags.ts' });

describe('BuildFlags', () => {
  beforeEach(() => localStorage.clear());
  it('has the middle row (D9), Bulletins (B1g) and Quizzes (Q6) on', () => {
    expect(BuildFlags.on('dashRow')).toBe(true);
    expect(BuildFlags.on('bulletins')).toBe(true);
    expect(BuildFlags.on('quizzes')).toBe(true);
  });
  it("keeps the middle row on whatever an old 'fv-build-dashRow' says", () => {
    for (const v of ['1', '0', '']) {
      localStorage.setItem('fv-build-dashRow', v);
      expect(BuildFlags.on('dashRow')).toBe(true);
    }
  });
  it("keeps Bulletins on whatever an old 'fv-build-bulletins' says", () => {
    for (const v of ['1', '0', '']) {
      localStorage.setItem('fv-build-bulletins', v);
      expect(BuildFlags.on('bulletins')).toBe(true);
    }
  });
  it("keeps Quizzes on whatever an old 'fv-build-quizzes' says", () => {
    for (const v of ['1', '0', '']) {
      localStorage.setItem('fv-build-quizzes', v);
      expect(BuildFlags.on('quizzes')).toBe(true);
    }
  });
  it('a flag on by default stays on when storage throws', () => {
    const real = localStorage.getItem;
    localStorage.getItem = () => {
      throw new Error('blocked');
    };
    try {
      expect(BuildFlags.on('quizzes')).toBe(true);
      expect(BuildFlags.on('dashRow')).toBe(true);
      expect(BuildFlags.on('bulletins')).toBe(true);
    } finally {
      localStorage.getItem = real;
    }
  });
  it('treats an unknown name as off, even with its key set', () => {
    localStorage.setItem('fv-build-nope', '1');
    expect(BuildFlags.on('nope')).toBe(false);
  });
});
