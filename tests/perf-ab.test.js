/**
 * The same-machine speed check (scripts/perf-ab.mjs, .github/workflows/perf-ab.yml): which pull requests it times,
 * how it reads the rounds, and when it fails. It fails only when the branch is slower than its base by more than 10%
 * on every page, or never draws a page the base draws.
 */
import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LIMIT, MARK, comment, median, readRuns, summarize, verdict, wanted } from '../scripts/perf-ab.mjs';

describe('wanted', () => {
  it('times a pull request that changes a page, the build, the converter or this check', () => {
    for (const f of [
      'teacher/app.html',
      'teacher-mobile/index.html',
      's/index.html',
      'scripts/build.sh',
      'scripts/sw-precache.mjs',
      'scripts/modules/convert.mjs',
      '.github/workflows/perf-ab.yml',
      'e2e-perf/speed.spec.js',
    ])
      expect(wanted(['docs/x.md', f], '').run, f).toBe(true);
  });

  it('times an app file only when an import or export line changed', () => {
    const body = ['--- a/shared/x.js', '+++ b/shared/x.js', '@@ -1 +1 @@', '-  var a = 1;', '+  var a = 2;'].join('\n');
    expect(wanted(['shared/x.js'], body).run).toBe(false);
    const imp = ['--- a/shared/x.js', '+++ b/shared/x.js', '@@ -1,0 +1 @@', "+import { esc } from './html.js';"].join(
      '\n',
    );
    expect(wanted(['shared/x.js'], imp)).toEqual({ run: true, why: 'changes 1 import or export line(s) in app files' });
    const exp = ['@@ -3 +3 @@', '-window.X = (function () {', '+export const X = (function () {'].join('\n');
    expect(wanted(['teacher/y.js'], exp).run).toBe(true);
  });

  it('skips docs, tests and other files', () => {
    expect(wanted(['docs/testing.md', 'tests/a.test.js', 'e2e/b.spec.js', 'teacher/styles.css'], '').run).toBe(false);
  });
});

describe('reading the rounds', () => {
  function site(rounds) {
    const dir = mkdtempSync(join(tmpdir(), 'perf-ab-'));
    rounds.forEach(([side, i, pages]) => {
      mkdirSync(join(dir, side + '-' + i));
      for (const [name, readyMs] of Object.entries(pages))
        writeFileSync(join(dir, side + '-' + i, name + '.json'), JSON.stringify({ name, readyMs }));
      writeFileSync(join(dir, side + '-' + i, 'report.json'), '{}');
    });
    writeFileSync(join(dir, 'a-1.log'), 'a log beside the rounds');
    return dir;
  }

  it('collects each page by side, in round order, past the logs', () => {
    const dir = site([
      ['a', 1, { Gradebook: 2000 }],
      ['b', 1, { Gradebook: 2100 }],
      ['a', 10, { Gradebook: 2010 }],
      ['a', 2, { Gradebook: 1990 }],
      ['b', 2, { Gradebook: 2050 }],
    ]);
    expect(readRuns(dir)).toEqual({ Gradebook: { a: [2000, 1990, 2010], b: [2100, 2050] } });
  });

  it('takes the middle value, the lower of two middles', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2);
    expect(median([])).toBe(null);
  });
});

describe('verdict', () => {
  const rows = pairs =>
    summarize(Object.fromEntries(pairs.map(([name, a, b]) => [name, { a: [a, a, a], b: b == null ? [] : [b, b, b] }])));

  it('fails only when every page is slower by more than the limit', () => {
    expect(LIMIT).toBe(10);
    expect(
      verdict(
        rows([
          ['Gradebook', 2000, 2300],
          ['Assignments', 1500, 1700],
        ]),
      ),
    ).toMatch(/every page/);
    expect(
      verdict(
        rows([
          ['Gradebook', 2000, 2300],
          ['Assignments', 1500, 1600],
        ]),
      ),
    ).toBe(null);
    expect(verdict(rows([['Gradebook', 2000, 2200]]))).toBe(null); // exactly 10% is not more
    expect(
      verdict(
        rows([
          ['Gradebook', 2000, 1800],
          ['Assignments', 1500, 1400],
        ]),
      ),
    ).toBe(null);
  });

  it('fails when the branch never drew a page the base drew', () => {
    expect(
      verdict(
        rows([
          ['Gradebook', 2000, 2000],
          ['Phone grade tab', 600, null],
        ]),
      ),
    ).toMatch(/never drew Phone grade tab/);
  });
});

describe('the comment', () => {
  it('starts with the mark the workflow finds it by, and shows medians and the difference', () => {
    const summary = summarize({ Gradebook: { a: [2000, 2100, 1900], b: [2050, 2150, 1950] } });
    const md = comment(summary, 'a'.repeat(40), 'b'.repeat(40), null);
    expect(md.startsWith(MARK)).toBe(true);
    expect(md).toContain('| Gradebook | 2000 | 2050 | +2.5% |');
    expect(md).toContain('median of 3 rounds');
    expect(md).toContain('Passes');
    expect(comment(summary, 'a', 'b', 'slower than the base by more than 10% on every page')).toContain('**Fails:**');
  });

  it('the workflow finds its own comment by the same mark', () => {
    const yml = readFileSync(new URL('../.github/workflows/perf-ab.yml', import.meta.url), 'utf-8');
    expect(MARK.startsWith('<!-- perf-ab:')).toBe(true);
    expect(yml).toContain('startswith("<!-- perf-ab:")');
  });
});
