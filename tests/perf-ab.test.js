/**
 * The same-machine speed check (scripts/perf-ab.mjs, .github/workflows/perf-ab.yml): which pull requests it times,
 * how it reads the rounds, and when it fails. It fails only when the branch is slower than its base by more than 10%
 * on every page, or never draws a page the base draws.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  INSTRUMENT,
  LIMIT,
  MARK,
  NET_NAME,
  comment,
  instrumentChanges,
  median,
  plannedRuns,
  readRuns,
  runOptions,
  summarize,
  verdict,
  wanted,
  withInstrument,
} from '../scripts/perf-ab.mjs';

describe('wanted', () => {
  it('times a pull request that changes a page, the build, the converter or this check', () => {
    for (const f of [
      'teacher/app.html',
      'teacher-mobile/index.html',
      's/index.html',
      'scripts/build.sh',
      'scripts/build-vite.sh',
      'vite.config.mjs',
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

  it('keeps a slow-network round apart from the slowed CPU, under its own name', () => {
    const dir = site([
      ['a', 1, { 'Phone grade tab': 900 }],
      ['a-net', 1, { 'Phone grade tab': 31000 }],
      ['b-net', 1, { 'Phone grade tab': 30500 }],
      ['b', 1, { 'Phone grade tab': 880 }],
      ['a-net', 2, { 'Phone grade tab': 32000 }],
    ]);
    expect(readRuns(dir)).toEqual({
      'Phone grade tab': { a: [900], b: [880] },
      [NET_NAME('Phone grade tab')]: { a: [31000, 32000], b: [30500] },
    });
    expect(NET_NAME('Phone grade tab')).toBe('Phone grade tab (slow network)');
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

  it('fails when the base never drew a page the branch drew: no comparison is no pass', () => {
    const summary = summarize({ Gradebook: { a: [2000], b: [2000] }, 'Phone grade tab': { a: [], b: [600, 610] } });
    expect(verdict(summary)).toBe('the base never drew Phone grade tab, so there is nothing to compare');
  });
});

describe('run: the rounds it times', () => {
  it('about 20 rounds by default, the slowed CPU on every page, then the slow network on the phone and student page', () => {
    const o = runOptions([]);
    expect(o).toEqual({
      rounds: 20,
      grep: null,
      netGrep: 'Phone grade tab|Student page',
      net: 'fast3g',
      cpu: 4,
      port: 8349,
    });
    expect(plannedRuns({ ...o, rounds: 2 }).map(r => `${r.dir} ${JSON.stringify(r.env)} ${r.grep}`)).toEqual([
      'a-1 {"PERF_CPU":"4"} null',
      'b-1 {"PERF_CPU":"4"} null',
      'a-net-1 {"PERF_NET":"fast3g"} Phone grade tab|Student page',
      'b-net-1 {"PERF_NET":"fast3g"} Phone grade tab|Student page',
      'a-2 {"PERF_CPU":"4"} null',
      'b-2 {"PERF_CPU":"4"} null',
      'a-net-2 {"PERF_NET":"fast3g"} Phone grade tab|Student page',
      'b-net-2 {"PERF_NET":"fast3g"} Phone grade tab|Student page',
    ]);
  });

  it('takes its options, and --net none leaves the slow network out', () => {
    const o = runOptions(['--rounds', '3', '--grep', 'Phone grade tab', '--net', 'none', '--port', '8391']);
    expect(plannedRuns(o).map(r => r.dir)).toEqual(['a-1', 'b-1', 'a-2', 'b-2', 'a-3', 'b-3']);
    expect(plannedRuns(o).every(r => r.grep === 'Phone grade tab')).toBe(true);
    expect(() => runOptions(['--rounds'])).toThrow(/needs a value/);
    expect(() => runOptions(['--fast', '1'])).toThrow(/unknown option/);
  });

  it('--builds old,vite names each side’s build, so one checkout given twice times its two builds', () => {
    const o = runOptions(['--builds', 'old,vite', '--rounds', '1']);
    expect(plannedRuns(o).map(r => `${r.dir} ${JSON.stringify(r.env)}`)).toEqual([
      'a-1 {"PERF_CPU":"4","FV_BUILD":"old"}',
      'b-1 {"PERF_CPU":"4","FV_BUILD":""}',
      'a-net-1 {"PERF_NET":"fast3g","FV_BUILD":"old"}',
      'b-net-1 {"PERF_NET":"fast3g","FV_BUILD":""}',
    ]);
    // Either order, and the same build twice (a run against itself, for the noise).
    expect(runOptions(['--builds', 'vite,old']).builds).toEqual({ a: '', b: 'old' });
    expect(runOptions(['--builds', 'vite,vite']).builds).toEqual({ a: '', b: '' });
    for (const bad of ['vite', 'old,vite,old', 'old,rollup', 'dist,vite', ','])
      expect(() => runOptions(['--builds', bad]), bad).toThrow('--builds takes two builds, each old or vite');
    // Without the flag no run names a build: each side builds what the environment says, the Vite build unless told.
    expect(plannedRuns(runOptions(['--rounds', '1'])).every(r => !('FV_BUILD' in r.env))).toBe(true);
  });

  it('times both sides with the branch’s speed spec, which knows the slow network', () => {
    expect(INSTRUMENT).toEqual(['e2e-perf/speed.spec.js', 'playwright.perf.config.js']);
    const spec = readFileSync(new URL('../e2e-perf/speed.spec.js', import.meta.url), 'utf-8');
    expect(spec).toContain("cdp.send('Network.emulateNetworkConditions'");
    const yml = readFileSync(new URL('../.github/workflows/perf-ab.yml', import.meta.url), 'utf-8');
    expect(yml).toContain('node scripts/perf-ab.mjs run ../a ../b');
  });
});

describe('run: the base checkout afterwards', () => {
  it("puts the base's own speed spec back, and takes away one it did not have", () => {
    const root = mkdtempSync(join(tmpdir(), 'perf-ab-'));
    const a = join(root, 'a');
    const b = join(root, 'b');
    for (const d of [a, b]) mkdirSync(join(d, 'e2e-perf'), { recursive: true });
    writeFileSync(join(a, INSTRUMENT[0]), 'base spec');
    for (const f of INSTRUMENT) writeFileSync(join(b, f), 'branch ' + f);
    const during = withInstrument(a, b, () => INSTRUMENT.map(f => readFileSync(join(a, f), 'utf-8')));
    expect(during).toEqual(INSTRUMENT.map(f => 'branch ' + f));
    expect(readFileSync(join(a, INSTRUMENT[0]), 'utf-8')).toBe('base spec');
    expect(existsSync(join(a, INSTRUMENT[1]))).toBe(false);
    expect(() =>
      withInstrument(a, b, () => {
        throw new Error('a round failed');
      }),
    ).toThrow('a round failed');
    expect(readFileSync(join(a, INSTRUMENT[0]), 'utf-8')).toBe('base spec');
    rmSync(root, { recursive: true, force: true });
  });
});

describe('the comment', () => {
  it('shows the slowest round of each side and its difference too', () => {
    const summary = summarize({ Gradebook: { a: [2000, 2100, 1900], b: [2050, 2310, 1950] } });
    expect(summary[0]).toMatchObject({ ma: 2000, mb: 2050, pct: 2.5, xa: 2100, xb: 2310, xpct: 10 });
    expect(comment(summary, 'a', 'b', null)).toContain('| Gradebook | 2000 | 2050 | +2.5% | 2100 | 2310 | +10% |');
  });

  it('starts with the mark the workflow finds it by, and shows medians and the difference', () => {
    const summary = summarize({ Gradebook: { a: [2000, 2100, 1900], b: [2050, 2150, 1950] } });
    const md = comment(summary, 'a'.repeat(40), 'b'.repeat(40), null);
    expect(md.startsWith(MARK)).toBe(true);
    expect(md).toContain('| Gradebook | 2000 | 2050 | +2.5% |');
    expect(md).toContain('median of 3 rounds');
    expect(md).toContain('Passes');
    expect(comment(summary, 'a', 'b', 'slower than the base by more than 10% on every page')).toContain('**Fails:**');
  });

  it('says so when the pull request changes how pages are timed', () => {
    const summary = summarize({ Gradebook: { a: [2000], b: [2050] } });
    expect(comment(summary, 'a', 'b', null)).not.toContain('changes how pages are timed');
    expect(comment(summary, 'a', 'b', null, ['e2e-perf/speed.spec.js'])).toContain(
      '**This pull request changes how pages are timed** (`e2e-perf/speed.spec.js`).',
    );
  });

  it("finds the speed spec's files a pull request changes, and none where git cannot tell", () => {
    expect(instrumentChanges('HEAD', 'HEAD')).toEqual([]);
    expect(instrumentChanges('no-such-commit', 'HEAD')).toEqual([]);
  });

  it('the workflow finds its own comment by the same mark', () => {
    const yml = readFileSync(new URL('../.github/workflows/perf-ab.yml', import.meta.url), 'utf-8');
    expect(MARK.startsWith('<!-- perf-ab:')).toBe(true);
    expect(yml).toContain('startswith("<!-- perf-ab:")');
  });
});
