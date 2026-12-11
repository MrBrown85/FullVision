/**
 * Mutation testing's planted bugs and report (scripts/mutate/mutants.mjs, scripts/mutate/report.mjs;
 * docs/testing.md, "Mutation testing"). The run itself is weekly on GitHub (.github/workflows/mutation.yml); these
 * check that the list of changes is the fixed one, leaves text and messages alone, and reads back the same each time.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { listMutants, applyMutant, instrument, parse } from '../scripts/mutate/mutants.mjs';
import { score, survivorsByFunction, renderReport, renderSummary, context } from '../scripts/mutate/report.mjs';

const pairs = src => listMutants(src).map(m => `${m.operator}: ${m.original} -> ${m.replacement}`);

describe('mutate: the planted bugs', () => {
  it('moves a boundary, swaps an operator and negates a condition', () => {
    const src = 'function letter(p) {\n  if (p >= 86) return "A";\n  return p + 1 > 2 && p < 9 ? "B" : "C";\n}\n';
    const list = pairs(src);
    expect(list).toContain('boundary: >= -> >');
    expect(list).toContain('number: 86 -> 87');
    expect(list).toContain('negate-condition: p >= 86 -> !(p >= 86)');
    expect(list).toContain('arithmetic: + -> -');
    expect(list).toContain('logical: && -> ||');
    expect(list).toContain('boundary: < -> <=');
    for (const m of listMutants(src)) expect(m.fn).toBe('letter');
  });

  it('turns ?? into ||, so a score of 0 read as no score is caught', () => {
    expect(pairs('function f(s) { return s ?? 1; }')).toContain('logical: ?? -> ||');
  });

  it('rounds the other way and empties a return', () => {
    const list = pairs('function f(x) { return Math.round(x * 10) / 10; }');
    expect(list).toContain('math: round -> floor');
    expect(list).toContain('empty-return: Math.round(x * 10) / 10 -> undefined');
  });

  it('leaves strings, joined text, console calls and error messages alone', () => {
    const src =
      'function f(n) {\n' +
      "  console.log('n is ' + (n + 1));\n" +
      "  if (n < 0) throw new Error('No grade at ' + (n - 1));\n" +
      "  return 'Level ' + n;\n" +
      '}\n';
    const list = pairs(src);
    expect(list.some(p => p.startsWith('arithmetic'))).toBe(false);
    expect(list.some(p => p.includes('n - 1') || p.includes('n + 1'))).toBe(false);
    expect(list.filter(p => p.includes("'") && !p.startsWith('empty-return'))).toEqual([]);
    expect(list).toContain('boundary: < -> <=');
  });

  it('gives the same list every time, in source order, numbered from 1', () => {
    const calc = readFileSync(new URL('../shared/calc.js', import.meta.url), 'utf-8');
    const a = listMutants(calc);
    const b = listMutants(calc);
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(1000);
    expect(a.map(m => m.id)).toEqual(a.map((_m, i) => i + 1));
    for (let i = 1; i < a.length; i++) expect(a[i].start).toBeGreaterThanOrEqual(a[i - 1].start);
  });

  it('leaves calc.js parseable after every kind of change', () => {
    const calc = readFileSync(new URL('../shared/calc.js', import.meta.url), 'utf-8');
    const seen = new Set();
    for (const m of listMutants(calc)) {
      // The first of each kind, and every fortieth: a mutant that does not parse would count as caught.
      if (seen.has(m.operator) && m.id % 40) continue;
      seen.add(m.operator);
      expect(() => parse(applyMutant(calc, m)), `${m.id} ${m.operator} line ${m.line}`).not.toThrow();
    }
    expect(seen.size).toBe(12);
  });

  it('keeps only the lines asked for', () => {
    const src = 'function f(a) {\n  return a > 1;\n}\nfunction g(b) {\n  return b < 2;\n}\n';
    const only = listMutants(src, { lines: [5, 5] });
    expect(only.length).toBeGreaterThan(0);
    expect(only.every(m => m.line === 5 && m.fn === 'g')).toBe(true);
  });

  it('applies one change and leaves the text parseable', () => {
    const src = 'function f(a) { return a >= 86; }';
    const m = listMutants(src).find(x => x.operator === 'boundary');
    expect(applyMutant(src, m)).toBe('function f(a) { return a > 86; }');
  });

  it('puts a probe in every function, after a directive, that runs', () => {
    const src = "function f(a) { 'use strict'; return [1, 2].map(x => x + a); }";
    const probed = instrument(src);
    globalThis.__fvMutHits = {};
    const f = new Function(probed + '; return f;')();
    expect(f(1)).toEqual([2, 3]);
    expect(Object.keys(globalThis.__fvMutHits).sort()).toEqual(['0', '1']);
    expect(probed).toMatch(/^function f\(a\) \{ 'use strict';\(globalThis/);
    delete globalThis.__fvMutHits;
  });
});

describe('mutate: the report', () => {
  const r = (id, status, fn, line) => ({
    id,
    status,
    fn,
    line,
    column: 1,
    operator: 'boundary',
    contextBefore: 'a >= 86',
    contextAfter: 'a > 86',
    by: null,
  });
  const results = [
    r(1, 'killed', 'letter', 3),
    r(2, 'survived', 'letter', 9),
    r(3, 'survived', 'round', 20),
    r(4, 'survived', 'letter', 4),
    r(5, 'timeout', 'round', 21),
    r(6, 'no-coverage', 'unused', 30),
  ];
  const meta = { file: 'shared/calc.js', tests: ['tests/calc.test.js'], workers: 2, minutes: 1.5, commit: 'abc' };

  it('counts killed and timed out as caught', () => {
    expect(score(results)).toMatchObject({ caught: 2, total: 6, survived: 3, 'no-coverage': 1, percent: 33.3 });
  });

  it('groups survivors by function, most first, each by line', () => {
    const g = survivorsByFunction(results);
    expect(g.map(x => [x.fn, x.mutants.length])).toEqual([
      ['letter', 2],
      ['round', 1],
      ['unused', 1],
    ]);
    expect(g[0].mutants.map(m => m.line)).toEqual([4, 9]);
  });

  it('writes the same report for the same results, in any order', () => {
    const a = renderReport(results, meta);
    expect(renderReport([...results].reverse(), meta)).toBe(a);
    expect(a).toContain('shared/calc.js:4:1 boundary: `a >= 86` → `a > 86`');
    expect(renderSummary(results, meta)).toContain('| letter | 2 | 4 |');
  });

  it('shows the line around a change', () => {
    const text = 'x = 1;\nif (pct >= 86) grade = "A";\n';
    const at = text.indexOf('>=');
    expect(context(text, { start: at, end: at + 2, replacement: '>' })).toEqual({
      contextBefore: 'if (pct >= 86) grade = "A";',
      contextAfter: 'if (pct > 86) grade = "A";',
    });
  });
});
