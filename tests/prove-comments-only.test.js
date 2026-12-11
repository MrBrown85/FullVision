import { describe, it, expect } from 'vitest';
// @ts-ignore: plain .mjs script
import { sameCode, classify, isAppFile } from '../scripts/prove-comments-only.mjs';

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
  it('knows the app folders', () => {
    expect(isAppFile('shared/calc.js')).toBe(true);
    expect(isAppFile('s/app.js')).toBe(true);
    expect(isAppFile('scripts/x.js')).toBe(false);
    expect(isAppFile('tests/x.js')).toBe(false);
  });
  it('fails an added or deleted app file, skips others', () => {
    expect(classify('shared/a.js', true, true)).toBe('compare');
    expect(classify('tests/a.js', true, true)).toBe('compare');
    expect(classify('teacher/a.js', false, true)).toBe('fail-added');
    expect(classify('teacher-mobile/a.js', true, false)).toBe('fail-deleted');
    expect(classify('tests/new.test.js', false, true)).toBe('skip-added');
    expect(classify('scripts/old.js', true, false)).toBe('skip-deleted');
  });
});

describe('prove-comments-only, modules', () => {
  it('reads a file that uses import', () => {
    expect(sameCode("import a from 'a';\nf(a);\n", "import a from 'a'; // x\nf(a);\n")).toBe(true);
    expect(sameCode("import a from 'a';\nf(a);\n", "import a from 'b';\nf(a);\n")).toBe(false);
  });
});
