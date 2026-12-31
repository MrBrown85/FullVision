/**
 * Mutation testing's planted bugs and report (scripts/mutate/mutants.mjs, scripts/mutate/report.mjs;
 * docs/testing.md, "Mutation testing"). The run itself is weekly on GitHub (.github/workflows/mutation.yml); these
 * check that the list of changes is the fixed one, leaves text and messages alone, and reads back the same each time;
 * that results are kept as they go, a stopped run carries on, and shards split the mutants and merge back as one.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs, { readFileSync } from 'node:fs';
import { appSource } from './helpers/app-source.js';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { listMutants, applyMutant, instrument, parse } from '../scripts/mutate/mutants.mjs';
import { score, survivorsByFunction, renderReport, renderSummary, context } from '../scripts/mutate/report.mjs';
import { parseShard, shardOf, textHash, openRun, readRun, mergeRuns } from '../scripts/mutate/store.mjs';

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

  it('reads the calculator as the weekly run does', () => {
    const said = execFileSync('node', ['scripts/mutate.mjs', '--list'], { encoding: 'utf8', maxBuffer: 1e8 });
    expect(Number(said.match(/(\d+) mutants\n$/)?.[1])).toBeGreaterThan(50);
  });

  it('gives the same list every time, in source order, numbered from 1', () => {
    const grades = appSource(new URL('../layer/grades/grades.ts', import.meta.url));
    const a = listMutants(grades);
    const b = listMutants(grades);
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(50);
    expect(a.map(m => m.id)).toEqual(a.map((_m, i) => i + 1));
    for (let i = 1; i < a.length; i++) expect(a[i].start).toBeGreaterThanOrEqual(a[i - 1].start);
  });

  it('leaves the calculator parseable after every kind of change', () => {
    const grades = appSource(new URL('../layer/grades/grades.ts', import.meta.url));
    const seen = new Set();
    for (const m of listMutants(grades)) {
      // The first of each kind, and every fortieth: a mutant that does not parse would count as caught.
      if (seen.has(m.operator) && m.id % 40) continue;
      seen.add(m.operator);
      expect(() => parse(applyMutant(grades, m)), `${m.id} ${m.operator} line ${m.line}`).not.toThrow();
    }
    expect(seen.size).toBeGreaterThan(6);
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
  const meta = {
    file: 'layer/grades/grades.ts',
    tests: ['tests/bc-rules.test.js'],
    workers: 2,
    minutes: 1.5,
    commit: 'abc',
  };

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
    expect(a).toContain('layer/grades/grades.ts:4:1 boundary: `a >= 86` → `a > 86`');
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

describe('mutate: results kept as they go', () => {
  const dirs = [];
  const tmp = () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-mutate-test-'));
    dirs.push(d);
    return d;
  };
  afterEach(() => {
    while (dirs.length) fs.rmSync(dirs.pop(), { recursive: true, force: true });
  });
  const run = (over = {}) => ({
    file: 'layer/grades/grades.ts',
    hash: 'abc',
    tests: ['tests/bc-rules.test.js'],
    count: 4,
    ...over,
  });
  const result = (id, status = 'killed') => ({ id, status, fn: 'f', line: id, column: 1, operator: 'boundary' });
  const lines = dir => fs.readFileSync(path.join(dir, 'results.jsonl'), 'utf8').trim().split('\n');

  it('splits the mutants into shards that cover each once, every n-th from the k-th', () => {
    const mutants = Array.from({ length: 4373 }, (_m, i) => ({ id: i + 1 }));
    const shards = [1, 2, 3, 4, 5, 6, 7, 8].map(k => shardOf(mutants, { k, n: 8 }));
    expect(
      shards
        .flat()
        .map(m => m.id)
        .sort((a, b) => a - b),
    ).toEqual(mutants.map(m => m.id));
    expect(Math.max(...shards.map(s => s.length)) - Math.min(...shards.map(s => s.length))).toBeLessThanOrEqual(1);
    expect(shards[1].slice(0, 3).map(m => m.id)).toEqual([2, 10, 18]);
    expect(shardOf(mutants, null)).toBe(mutants);
  });

  it('reads k/n and refuses a shard that does not exist', () => {
    expect(parseShard('3/8')).toEqual({ k: 3, n: 8 });
    for (const bad of ['0/8', '9/8', '2', 'a/b', '1.5/3']) expect(() => parseShard(bad), bad).toThrow(/k\/n/);
  });

  it('puts each result on disk the moment it is added, before the run ends', () => {
    const dir = tmp();
    const store = openRun(dir, run());
    store.add(result(1));
    expect(lines(dir)).toHaveLength(1);
    store.add(result(2, 'survived'));
    expect(lines(dir).map(l => JSON.parse(l).id)).toEqual([1, 2]);
    // A run killed here keeps both: its folder alone gives a report, marked partial.
    const { results, meta } = mergeRuns([dir]);
    expect(results.map(r => r.status)).toEqual(['killed', 'survived']);
    expect(meta.expected).toBe(4);
    expect(renderReport(results, meta)).toContain('Partial: 2 of 4 mutants ran');
    expect(renderSummary(results, meta)).toContain('Partial: 2 of 4 mutants ran');
  });

  it('carries on a stopped run: the done mutants are skipped, a half-written last line is dropped', () => {
    const dir = tmp();
    const first = openRun(dir, run());
    first.add(result(1));
    first.add(result(2));
    fs.appendFileSync(path.join(dir, 'results.jsonl'), '{"id":3,"stat');
    const again = openRun(dir, run());
    expect([...again.done.keys()]).toEqual([1, 2]);
    again.add(result(3));
    again.add(result(4));
    expect(lines(dir).map(l => JSON.parse(l).id)).toEqual([1, 2, 3, 4]);
    const { results, meta } = mergeRuns([dir]);
    expect(results).toHaveLength(4);
    expect(renderReport(results, meta)).not.toContain('Partial');
  });

  it('refuses to mix in a run of other text, test files or shard, and starts over with fresh', () => {
    const dir = tmp();
    openRun(dir, run()).add(result(1));
    expect(() => openRun(dir, run({ hash: 'other' }))).toThrow(/other text or options.*--fresh/);
    expect(() => openRun(dir, run({ tests: ['tests/letter.test.js'] }))).toThrow(/--fresh/);
    expect(() => openRun(dir, run({ shard: { k: 1, n: 8 } }))).toThrow(/--fresh/);
    // A bigger --limit of the same run carries on.
    expect(openRun(dir, run({ count: 9 })).done.size).toBe(1);
    expect(openRun(dir, run({ hash: 'other' }), { fresh: true }).done.size).toBe(0);
    expect(readRun(dir).run.hash).toBe('other');
  });

  it('merges shards into one report, each mutant once, partial while a shard is missing', () => {
    const a = tmp();
    const b = tmp();
    const sa = openRun(a, run({ shard: { k: 1, n: 2 }, count: 2, workers: 4, minutes: 0 }));
    sa.add(result(1));
    sa.add(result(3, 'survived'));
    sa.update({ used: ['tests/bc-rules.test.js'], left: [], minutes: 30 });
    const sb = openRun(b, run({ shard: { k: 2, n: 2 }, count: 2, workers: 4 }));
    sb.add(result(2));
    sb.update({ minutes: 45, left: ['tests/x.test.js'] });
    const half = mergeRuns([a]);
    expect(half.meta.expected).toBe(2);
    const { results, meta } = mergeRuns([b, a, a]);
    expect(results.map(r => r.id)).toEqual([1, 2, 3]);
    expect(meta).toMatchObject({ expected: 4, workers: 8, minutes: 45, left: ['tests/x.test.js'], parts: 2 });
    expect(renderSummary(results, meta)).toContain('Partial: 3 of 4');
    sb.add(result(4));
    expect(renderSummary(...Object.values(mergeRuns([a, b])))).not.toContain('Partial');
  });

  it('refuses to merge shards of different text', () => {
    const a = tmp();
    const b = tmp();
    openRun(a, run());
    openRun(b, run({ hash: 'zzz' }));
    expect(() => mergeRuns([a, b])).toThrow(/different text/);
    expect(() => mergeRuns([])).toThrow(/--merge/);
    expect(() => mergeRuns([tmp()])).toThrow(/run.json/);
  });

  it('fingerprints the text, so ids are kept only for the same text', () => {
    expect(textHash('a')).toBe(textHash('a'));
    expect(textHash('a')).not.toBe(textHash('a '));
  });
});

describe('mutate: how the tests get the changed text', () => {
  it('loads the mutant in its place, and keeps no copy on disk between runs', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-mutate-test-'));
    const textFile = path.join(dir, 'w0.js');
    fs.writeFileSync(textFile, 'export const planted = 1;\n');
    const was = { target: process.env.FV_MUTATE_TARGET, text: process.env.FV_MUTATE_TEXT };
    const grades = path.resolve('layer/grades/grades.ts');
    process.env.FV_MUTATE_TARGET = grades;
    process.env.FV_MUTATE_TEXT = textFile;
    try {
      const url = new URL('../scripts/mutate/vitest.config.mjs?' + Date.now(), import.meta.url).href;
      const config = (await import(/* @vite-ignore */ url)).default;
      const plugin = config.plugins.find(p => p.name === 'fv-mutate');
      expect(plugin.load(grades)).toBe('export const planted = 1;\n');
      expect(plugin.load(grades + '?v=1')).toBe('export const planted = 1;\n');
      expect(plugin.load(path.resolve('shared/html.ts'))).toBe(null);
      // vitest's own cache on disk would hand every mutant the first text it saw.
      expect(config.test.fsModuleCache).toBe(false);
    } finally {
      for (const [k, v] of [
        ['FV_MUTATE_TARGET', was.target],
        ['FV_MUTATE_TEXT', was.text],
      ])
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
