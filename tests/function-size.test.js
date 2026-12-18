/**
 * Function-size limit.
 *
 * A new function may have at most 50 lines (FUNCTION_LIMIT in
 * scripts/size-limits.mjs; DECISIONS, "Size limits for new code"), counted as
 * ESLint's max-lines-per-function counts them. A function invoked where it is
 * written, such as the closure that wraps a page file, does not count.
 *
 * Functions already longer are listed in tests/size-baseline/, by name in
 * their source file's own small file (`"functions"` in
 * tests/size-baseline/teacher/page-assignments.ts.json, such as
 * `render > forEach callback 2`), with their length: a listed function may not grow, and when it shrinks its
 * number comes down (`node scripts/size-limits.mjs --update`). A function cut
 * to another file keeps its entry: --update follows it.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BASELINE_DIR,
  fileProblems,
  functionProblems,
  longFunctions,
  measure,
  readBaselines,
  updated,
  writeBaselines,
} from '../scripts/size-limits.mjs';

describe('function size limit', () => {
  it('no function is over its limit, and every listed number matches its function', () => {
    expect(functionProblems(measure(), readBaselines().functions).join('\n')).toBe('');
  });

  it('names a function by where it sits, and leaves out a closure invoked in place', () => {
    const body = n => Array.from({ length: n }, (_, i) => `    x${i}();`).join('\n');
    const src = [
      'window.Page = (function () {',
      '  function render() {',
      body(3),
      '    list.forEach(function () {',
      body(55),
      '    });',
      '  }',
      '  var api = {',
      '    save: function () {',
      body(60),
      '    },',
      '  };',
      '  return api;',
      '})();',
    ].join('\n');
    const found = longFunctions(src, 50);
    expect(Object.keys(found).sort()).toEqual(['render', 'render > forEach callback 1', 'save']);
    expect(found['render > forEach callback 1'].lines).toBe(57);
  });

  it('--update lists a new long file only when listed files shrank by nearly as much', () => {
    const fn = (file, name, lines) => ({ [file + ' :: ' + name]: { lines, line: 1, file, name } });
    // A 1,000-line part cut from a listed file, with 100 lines of wiring.
    const cut = { files: { 'a.js': 2100, 'a-part.js': 1100 }, functions: fn('a-part.js', 'big', 300) };
    const u = updated(cut, { 'a.js': 3000 }, { 'a.js :: big': 300 });
    expect(u.files).toEqual({ 'a-part.js': 1100, 'a.js': 2100 });
    expect(u.functions).toEqual({ 'a-part.js :: big': 300 });
    expect(fileProblems(cut, u.files).concat(functionProblems(cut, u.functions))).toEqual([]);
    // New code: nothing shrank to pay for it, so it is not listed and still fails.
    const fresh = { files: { 'a.js': 3000, 'new.js': 900 }, functions: {} };
    const v = updated(fresh, { 'a.js': 3000 }, {});
    expect(v.files).toEqual({ 'a.js': 3000 });
    expect(fileProblems(fresh, v.files)).toHaveLength(1);
    // New code slipped in beside a move: together they outgrow what left, so none is listed.
    const both = { files: { 'a.js': 2100, 'a-part.js': 1100, 'new.js': 900 }, functions: {} };
    expect(Object.keys(updated(both, { 'a.js': 3000 }, {}).files)).toEqual(['a.js']);
  });

  it('keeps the baseline as one small file per source file, so two limits in two files never touch the same lines', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-size-'));
    const dir = path.join(root, BASELINE_DIR);
    const files = { 'teacher/a.js': 900 };
    const functions = { 'teacher/a.js :: render': 80, 'teacher/b.js :: big > forEach callback 1': 70 };
    writeBaselines(files, functions, root);
    expect(fs.readFileSync(path.join(dir, 'teacher/a.js.json'), 'utf8')).toBe(
      '{\n  "lines": 900,\n  "functions": {\n    "render": 80\n  }\n}\n',
    );
    expect(readBaselines(root)).toEqual({ files, functions });
    // A limit raised in b.js rewrites b.js's file only.
    const before = fs.statSync(path.join(dir, 'teacher/a.js.json')).mtimeMs;
    writeBaselines(files, { ...functions, 'teacher/b.js :: big > forEach callback 1': 75 }, root);
    expect(fs.statSync(path.join(dir, 'teacher/a.js.json')).mtimeMs).toBe(before);
    expect(readBaselines(root).functions['teacher/b.js :: big > forEach callback 1']).toBe(75);
    // A source file with no limit left has no file, and its empty folder goes.
    writeBaselines({}, { 'teacher/b.js :: big > forEach callback 1': 75 }, root);
    expect(fs.existsSync(path.join(dir, 'teacher/a.js.json'))).toBe(false);
    writeBaselines({}, {}, root);
    expect(fs.existsSync(path.join(dir, 'teacher'))).toBe(false);
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('a grown file or function fails against the folder', () => {
    const { files, functions } = readBaselines();
    const [file, limit] = Object.entries(files)[0];
    const [key, fnLimit] = Object.entries(functions)[0];
    const [src, name] = key.split(' :: ');
    const grown = {
      files: { [file]: limit + 1 },
      functions: { [key]: { lines: fnLimit + 1, line: 1, file: src, name } },
    };
    expect(fileProblems(grown, { [file]: limit })[0]).toContain('may not grow past');
    expect(functionProblems(grown, { [key]: fnLimit })[0]).toContain('may not grow past');
  });

  it('the old one-file baselines are gone and stay gone', () => {
    const root = path.resolve(import.meta.dirname, '..');
    expect(fs.existsSync(path.join(root, 'tests/file-size-baseline.json'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'tests/function-size-baseline.json'))).toBe(false);
    const stray = [];
    const walk = rel => {
      for (const e of fs.readdirSync(path.join(root, BASELINE_DIR, rel), { withFileTypes: true })) {
        const sub = rel ? rel + '/' + e.name : e.name;
        if (e.isDirectory()) walk(sub);
        else if (!/\.(js|ts)\.json$/.test(e.name)) stray.push(sub);
      }
    };
    walk('');
    expect(stray).toEqual([]);
  });
});
