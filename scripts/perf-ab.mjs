#!/usr/bin/env node
/**
 * The same-machine speed check (.github/workflows/perf-ab.yml). A pull request that changes how pages load is timed
 * against its base on one runner, alternating base and branch, because two runners differ by more than such a change
 * does: on Dec 10 2026 paired runs on separate runners read one change as 33% slower and then 17% faster, while the
 * same commits on one runner were within 6%, and main against itself within 4%.
 *
 *   node scripts/perf-ab.mjs wanted BASE HEAD      prints run=true|false and why (for $GITHUB_OUTPUT)
 *   node scripts/perf-ab.mjs report DIR A B OUT    writes the comment to OUT; prints slower=true|false
 *
 * DIR holds one folder per timed run, named a-<round> or b-<round>, each with e2e-perf/speed.spec.js's JSON files.
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MARK = '<!-- perf-ab: written by .github/workflows/perf-ab.yml -->';
/** Slower than this on every page, by the medians of every round, fails the job. */
export const LIMIT = 10;

/** Files that change how a page loads, or this check itself. */
const LOADING = [
  /^teacher\/[^/]+\.html$/,
  /^teacher-mobile\/index\.html$/,
  /^s\/index\.html$/,
  /^login\.html$/,
  /^sw\.js$/,
  /^scripts\/(build|build-e2e)\.sh$/,
  /^scripts\/(sw-precache|modulepreload|perf-ab)\.mjs$/,
  /^scripts\/modules\//,
  /^e2e-perf\//,
  /^playwright\.perf\.config\.js$/,
  /^\.github\/workflows\/perf-ab\.yml$/,
];
const APP_JS = /^(shared|teacher|teacher-mobile|s)\/.+\.js$/;

/** Whether a pull request with these changed files and this diff of its app .js files needs timing, and why. */
export function wanted(files, appDiff) {
  const loading = files.filter(f => LOADING.some(re => re.test(f)));
  if (loading.length) return { run: true, why: 'changes ' + loading.slice(0, 5).join(', ') };
  const lines = appDiff.split('\n').filter(l => /^[+-]\s*(import|export)\b/.test(l) && !/^(\+\+\+|---)/.test(l));
  if (lines.length) return { run: true, why: 'changes ' + lines.length + ' import or export line(s) in app files' };
  return { run: false, why: 'no page-loading file and no import or export line changed' };
}

/** { page: { a: [ms…], b: [ms…] } } from DIR, in round order. */
export function readRuns(dir) {
  const rows = {};
  const runs = readdirSync(dir).filter(n => /^[ab]-\d+$/.test(n));
  for (const run of runs.sort((x, y) => Number(x.slice(2)) - Number(y.slice(2)))) {
    const side = run[0];
    for (const f of readdirSync(join(dir, run))) {
      if (!f.endsWith('.json') || f === 'report.json') continue;
      const r = JSON.parse(readFileSync(join(dir, run, f), 'utf-8'));
      if (typeof r.readyMs !== 'number') continue;
      (rows[r.name] ||= { a: [], b: [] })[side].push(r.readyMs);
    }
  }
  return rows;
}

/** The middle value (the lower of the two middles for an even count); null for none. */
export function median(xs) {
  if (!xs.length) return null;
  const s = [...xs].sort((x, y) => x - y);
  return s[Math.floor((s.length - 1) / 2)];
}

/** One row a page: its runs, medians and the branch's difference from the base, in percent. */
export function summarize(rows) {
  return Object.keys(rows)
    .sort()
    .map(name => {
      const { a, b } = rows[name];
      const ma = median(a);
      const mb = median(b);
      const pct = ma && mb != null ? Math.round((mb / ma - 1) * 1000) / 10 : null;
      return { name, a, b, ma, mb, pct };
    });
}

/** Why the job fails, or null: the branch slower than the base by more than LIMIT on every page, or a page the base
    draws that the branch never did. */
export function verdict(summary, limit = LIMIT) {
  const lost = summary.filter(r => r.a.length && !r.b.length).map(r => r.name);
  if (lost.length) return 'the branch never drew ' + lost.join(', ');
  const timed = summary.filter(r => r.pct != null);
  if (timed.length && timed.every(r => r.pct > limit))
    return `slower than the base by more than ${limit}% on every page`;
  return null;
}

/** The pull request comment. */
export function comment(summary, a, b, why) {
  const sign = p => (p == null ? '' : (p > 0 ? '+' : '') + p + '%');
  const rounds = Math.max(0, ...summary.map(r => Math.max(r.a.length, r.b.length)));
  const lines = [
    MARK,
    '## Speed, same machine',
    '',
    `Ready ms, median of ${rounds} rounds alternating base and branch on one runner at a quarter-speed CPU (base \`${a.slice(0, 9)}\`, branch \`${b.slice(0, 9)}\`). Main against itself this way moves about ±5%.`,
    '',
    '| Page | Base | Branch | Difference |',
    '| --- | ---: | ---: | ---: |',
    ...summary.map(r => `| ${r.name} | ${r.ma ?? 'none'} | ${r.mb ?? 'none'} | ${sign(r.pct)} |`),
    '',
    why ? `**Fails:** ${why}.` : `Passes: not slower than the base by more than ${LIMIT}% on every page.`,
    '',
    '<details><summary>Every round</summary>',
    '',
    '| Page | Base | Branch |',
    '| --- | --- | --- |',
    ...summary.map(r => `| ${r.name} | ${r.a.join(', ')} | ${r.b.join(', ')} |`),
    '',
    '</details>',
  ];
  return lines.join('\n') + '\n';
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, ...args] = process.argv.slice(2);
  if (cmd === 'wanted') {
    const [base, head] = args;
    const git = (...a) => execFileSync('git', a, { encoding: 'utf-8', maxBuffer: 1 << 28 });
    const files = git('diff', '--name-only', base, head).split('\n').filter(Boolean);
    const app = files.filter(f => APP_JS.test(f));
    const diff = app.length ? git('diff', '-U0', base, head, '--', ...app) : '';
    const w = wanted(files, diff);
    console.log('run=' + w.run);
    console.log('why=' + w.why);
  } else if (cmd === 'report') {
    const [dir, a, b, out] = args;
    const summary = summarize(readRuns(dir));
    const why = verdict(summary);
    writeFileSync(out, comment(summary, a, b, why));
    console.log('slower=' + !!why);
  } else {
    console.error('usage: perf-ab.mjs wanted BASE HEAD | report DIR A B OUT');
    process.exit(2);
  }
}
