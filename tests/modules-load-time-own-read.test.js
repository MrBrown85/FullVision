/**
 * Rule LOAD_TIME_OWN_READ (scripts/modules/prove.mjs): a name a file set on window in place, and as a module sets
 * only in the bridge at its end, is not on window until the whole file has run. shared/preview-send.ts set
 * window.StudentPage and then, as it loaded, read window.StudentPage in the next closure; converted, the read found
 * nothing and Preview as Student's Hand In My Work drew no screen (Dec 12 2026). The proof refuses that shape; a read
 * inside a function called later is fine.
 */
import { describe, expect, it } from 'vitest';
import { convert } from '../scripts/modules/convert.mjs';
import { proveFiles } from '../scripts/modules/prove.mjs';
import { overlay } from '../scripts/modules/repo.mjs';

const memRepo = files => ({ root: '/nowhere', list: () => Object.keys(files), read: rel => files[rel] ?? null });
const page = srcs =>
  '<!doctype html>\n<html><body>\n' +
  srcs.map(s => `<script defer src="/${s}"></script>\n`).join('') +
  '</body></html>\n';
const repoWith = src =>
  memRepo({
    'teacher-mobile/index.html': page(['teacher-mobile/two.js', 'teacher-mobile/user.js']),
    'teacher-mobile/two.js': src,
    'teacher-mobile/user.js': 'window.User = { go: () => [First, Second] };\n',
  });
const proof = src => {
  const repo = repoWith(src);
  const r = convert(repo, ['teacher-mobile/two.js']);
  if (!r.ok) return 'refused';
  const p = proveFiles(repo, overlay(repo, r.edits), ['teacher-mobile/two.js']);
  return p.ok ? 'converted' : p.lines.join(' ');
};

describe('LOAD_TIME_OWN_READ', () => {
  it('refuses a file whose next closure reads its first name from window as it loads', () => {
    const src =
      '// @ts-check\nwindow.First = (function () {\n  return { a: 1 };\n})();\n\n' +
      'window.Second = (function () {\n  var f = window.First;\n  return { b: f.a };\n})();\n';
    expect(proof(src)).toMatch(/LOAD_TIME_OWN_READ/);
  });

  it('converts one whose read of its own name waits for a call', () => {
    const src =
      '// @ts-check\nwindow.First = (function () {\n  return { a: 1 };\n})();\n\n' +
      'window.Second = (function () {\n  return { b: () => window.First.a };\n})();\n';
    expect(proof(src)).toBe('converted');
  });

  it("converts one that reads an old copy of its own name inside that name's own closure", () => {
    const src =
      '// @ts-check\nwindow.First = (function () {\n  if (window.First) window.First.stop();\n  return { a: 1, stop: function () {} };\n})();\n';
    expect(proof(src)).toBe('converted');
  });

  it('proves a hand-kept window set in place (the fix), as convert would leave it', () => {
    const src =
      '// @ts-check\nwindow.First = (function () {\n  return { a: 1 };\n})();\n\n' +
      'window.Second = (function () {\n  var f = window.First;\n  return { b: f.a };\n})();\n';
    const repo = repoWith(src);
    const fixed =
      '// @ts-check\nwindow.First = (function () {\n  return { a: 1 };\n})();\n\n' +
      'export const Second = (function () {\n  var f = window.First;\n  return { b: f.a };\n})();\n\n' +
      'window.Second = Second; // bridge until the classic files that read it import it\n';
    const edits = new Map([['teacher-mobile/two.js', fixed]]);
    const p = proveFiles(repo, overlay(repo, edits), ['teacher-mobile/two.js']);
    expect(p.lines.filter(l => /LOAD_TIME_OWN_READ/.test(l))).toEqual([]);
  });
});
