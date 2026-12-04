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
  COUNTS,
} from '../scripts/debt-counts.mjs';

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
});
