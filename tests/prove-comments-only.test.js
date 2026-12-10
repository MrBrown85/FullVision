import { describe, it, expect } from 'vitest';
// @ts-ignore: plain .mjs script
import { sameCode } from '../scripts/prove-comments-only.mjs';

describe('prove-comments-only', () => {
  it('passes when only a comment is added', () => {
    const a = 'function f(x) { return x + 1; }\n';
    const b = '/** @param {number} x */\nfunction f(x) { return x + 1; } // note\n';
    expect(sameCode(a, b)).toBe(true);
  });
  it('fails when code changes', () => {
    const a = 'function f(x) { return x + 1; }\n';
    const b = 'function f(x) { return x + 2; }\n';
    expect(sameCode(a, b)).toBe(false);
  });
});
