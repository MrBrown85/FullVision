import { describe, it, expect } from 'vitest';
import {
  parse,
  namedFunctions,
  countCopies,
  countInnerHtml,
  countTwoSpellings,
  countCacheClears,
  countLoadChecks,
  countVar,
  countImportant,
  compare,
  readRaises,
  COUNTS,
  appJsFiles,
  cssFiles,
  checkout,
  movedIn,
} from '../scripts/debt-counts.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const copies = (...sources) => countCopies(sources.flatMap(s => namedFunctions(parse(s))));

describe('debt counts', () => {
  it('counts a helper written out again word for word, whatever the spacing', () => {
    const a = 'function _plural(n, one, many) { return n + " " + (n === 1 ? one : many); }';
    const b = 'function _plural(n,one,many){\n  // same\n  return n + " " + (n === 1 ? one : many);\n}';
    expect(copies(a, b)).toBe(1);
    expect(copies(a, b, a)).toBe(2);
  });

  it('does not count a helper with the same name but different text, or a different name', () => {
    const a = 'function _plural(n, one, many) { return n + " " + (n === 1 ? one : many); }';
    expect(copies(a, 'function _plural(n, w) { return n + " " + w; }')).toBe(0);
    expect(copies(a, a.replace('_plural', 'plural'))).toBe(0);
  });

  it('counts `var f = function` copies', () => {
    const a = 'var M = function () { return window.RecordingModel; };';
    expect(copies(a, a)).toBe(1);
  });

  it('counts HTML built from text', () => {
    const src =
      'el.innerHTML = s; el.innerHTML += t; el.outerHTML = u; el.insertAdjacentHTML("beforeend", v); el.textContent = w; x = el.innerHTML;';
    expect(countInnerHtml(parse(src))).toBe(4);
  });

  it('counts a field read in both spellings once per chain', () => {
    const src = [
      'a = r.course_id || r.courseId;',
      'b = r.enrollment_id || r.enrollmentId || r.id || r.student_id || r.studentId;',
      'c = r.course_id ?? r.courseId ?? null;',
      'd = r.course_id || r.id;',
      'e = r.courseId && r.course_id;',
      'f = r["updated_at"] || r.updatedAt;',
    ].join('\n');
    expect(countTwoSpellings(parse(src))).toBe(4);
  });

  it('counts calls to clearProfCache, not its definition', () => {
    const src = 'function clearProfCache() {} clearProfCache(); window.clearProfCache(); a.clearProfCache && 1;';
    expect(countCacheClears(parse(src))).toBe(2);
  });

  it('counts typeof checks for names no part of the file declares', () => {
    const src = [
      'var Local = 1;',
      'if (typeof Local === "undefined") {}', // declared here: not counted
      'if (typeof BuildFlags !== "undefined") {}', // another file: counted
      '(function (cb) {',
      '  if (typeof cb === "function") cb();', // a parameter: not counted
      '  var inner;',
      '  if (typeof inner === "undefined") {}', // declared in the function: not counted
      '  if (typeof isDemoMode === "function") {}', // another file: counted
      '})();',
      'if (typeof window.X === "undefined") {}', // a property: not counted
    ].join('\n');
    expect(countLoadChecks(parse(src))).toBe(2);
  });

  it('counts var declarations, not let or const', () => {
    expect(
      countVar(parse('var a, b; let c; const d = 1; for (var i = 0; i < 1; i++) {} function f() { var e; }')),
    ).toBe(3);
  });

  it('counts !important outside CSS comments', () => {
    expect(countImportant('a { color: red !important; b: c ! important }\n/* x !important */')).toBe(2);
  });

  it('fails only when a count rises, and names its Board card', () => {
    const base = Object.fromEntries(COUNTS.map(c => [c.key, 10]));
    expect(compare(base, { ...base, varDeclarations: 9 })).toEqual([]);
    expect(compare(base, base)).toEqual([]);
    const problems = compare(base, { ...base, important: 11 });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('cq-css-important');
    expect(problems[0]).toContain('from 10 to 11');
  });

  it('lets through only a rise approved with its exact before and after counts', () => {
    const base = Object.fromEntries(COUNTS.map(c => [c.key, 10]));
    const raises = [{ key: 'important', from: 10, to: 11, approved: 'Colin, test', pr: 1, why: 'test' }];
    expect(compare(base, { ...base, important: 11 }, raises)).toEqual([]);
    expect(compare(base, { ...base, important: 12 }, raises)).toHaveLength(1);
    expect(compare({ ...base, important: 11 }, { ...base, important: 12 }, raises)).toHaveLength(1);
    expect(compare(base, { ...base, varDeclarations: 11 }, raises)).toHaveLength(1);
    expect(compare(base, { ...base, important: 12 })[0]).toContain('scripts/debt-raises.json');
  });

  it('keeps every approved raise well formed', () => {
    const raises = readRaises(path.resolve(__dirname, '..'));
    const keys = COUNTS.map(c => c.key);
    for (const r of raises) {
      expect(keys).toContain(r.key);
      expect(Number.isInteger(r.from) && Number.isInteger(r.to) && r.to > r.from).toBe(true);
      expect(r.approved).toMatch(/^Colin, \d{4}-\d{2}-\d{2}/);
      expect(Number.isInteger(r.pr)).toBe(true);
      expect(typeof r.why).toBe('string');
    }
  });

  it('counts only files git tracks in a checkout, and every file in a plain folder', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'debt-files-'));
    try {
      const put = (f, text) => {
        fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
        fs.writeFileSync(path.join(dir, f), text);
      };
      put('shared/a.js', 'var a;');
      put('teacher/a.css', 'x { color: red !important }');
      put('docs/not-app.js', 'var c;');
      put('shared/seed-data.js', 'var d;');
      expect(appJsFiles(dir)).toEqual(['shared/a.js']);
      expect(cssFiles(dir)).toEqual(['teacher/a.css']);
      const g = args => execFileSync('git', args, { cwd: dir, stdio: 'ignore' });
      g(['init', '-q']);
      g(['add', '.']);
      put('shared/untracked.js', 'var b;');
      put('test-results/report.css', 'y { color: blue !important }');
      expect(appJsFiles(dir)).toEqual(['shared/a.js']);
      expect(cssFiles(dir)).toEqual(['teacher/a.css']);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('counts a file moved into the app folders at the ref too, at its new path, so the move adds nothing', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'debt-moved-'));
    let base;
    try {
      const put = (f, text) => {
        fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
        fs.writeFileSync(path.join(dir, f), text);
      };
      const g = args => execFileSync('git', args, { cwd: dir, encoding: 'utf8' });
      g(['init', '-q']);
      g(['config', 'user.email', 'test@example.com']);
      g(['config', 'user.name', 'Test']);
      put('shared/a.js', 'var a;');
      put('page-auth.js', 'var one;\nvar two;\nfunction signIn() { return one + two; }\n');
      put('scripts/tool.js', 'var t;\nvar u;\n');
      g(['add', '.']);
      g(['commit', '-q', '-m', 'base']);
      const ref = g(['rev-parse', 'HEAD']).trim();
      g(['mv', 'page-auth.js', 'shared/page-auth.js']);
      g(['mv', 'scripts/tool.js', 'scripts/tool2.js']);
      g(['commit', '-q', '-m', 'move']);
      expect(movedIn(ref, dir)).toEqual([{ from: 'page-auth.js', to: 'shared/page-auth.js' }]);
      base = checkout(ref, dir);
      expect(appJsFiles(base)).toEqual(['shared/a.js', 'shared/page-auth.js']);
      const vars = root =>
        appJsFiles(root).reduce((n, f) => n + countVar(parse(fs.readFileSync(path.join(root, f), 'utf8'))), 0);
      expect(vars(base)).toBe(3);
      expect(vars(dir)).toBe(vars(base));
      /* Without the move the file is not counted at the ref: the rise this guards against. */
      g(['mv', 'shared/page-auth.js', 'page-auth.js']);
      g(['commit', '-q', '-m', 'back']);
      expect(movedIn(ref, dir)).toEqual([]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
      if (base) fs.rmSync(base, { recursive: true, force: true });
    }
  });
});
