#!/usr/bin/env node
/**
 * The same-machine speed check (.github/workflows/perf-ab.yml). A pull request that changes how pages load is timed
 * against its base on one runner, alternating base and branch, because two runners differ by more than such a change
 * does: on Dec 10 2026 paired runs on separate runners read one change as 33% slower and then 17% faster, while the
 * same commits on one runner were within 6%, and main against itself within 4%.
 *
 *   node scripts/perf-ab.mjs wanted BASE HEAD      prints run=true|false and why (for $GITHUB_OUTPUT)
 *   node scripts/perf-ab.mjs run A B DIR [--rounds 20] [--grep RE] [--net-grep RE] [--net fast3g|none] [--cpu 4]
 *                                                  [--port N] [--builds old,vite]
 *                                                  times checkout A (the base) and checkout B (the branch) in turn
 *   node scripts/perf-ab.mjs report DIR A B OUT    writes the comment to OUT; prints slower=true|false
 *
 * DIR holds one folder per timed run, named a-<round> or b-<round> (the slowed CPU) and a-net-<round> or
 * b-net-<round> (the slow network), each with e2e-perf/speed.spec.js's JSON files.
 *
 * `run` takes rounds of two kinds, each round alternating base and branch: the slowed CPU (PERF_CPU, every page the
 * spec times, or --grep's), then the slow network (PERF_NET, a cold load at Fast 3G's speed, --net-grep's pages:
 * the desktop's 500 files take minutes each that way). Each side builds and serves its own checkout, but both run
 * the branch's copy of the speed spec and its config, so the two are timed by the same instrument (a base from
 * before PERF_NET would otherwise not slow its network at all), and the base's own copies are put back afterwards;
 * the comment says when the pull request changes them. Slice 10 of docs/plans/es-modules-plan.md asks
 * about 20 rounds of each and a median no more than 5% slower.
 *
 * `--builds old,vite` names the build each side times (FV_BUILD, scripts/e2e-build.mjs): A's old build, dist-old/,
 * against B's Vite build, dist/. With one checkout given twice it times the two builds of one commit
 * (docs/plans/vite-plan.md, slice 2):
 *   node scripts/perf-ab.mjs run . . DIR --builds old,vite --rounds 6, then report DIR old vite OUT
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
  /^scripts\/build[^/]*\.sh$/,
  /^vite\.config\.mjs$/,
  /^scripts\/(sw-precache|modulepreload|perf-ab)\.mjs$/,
  /^scripts\/modules\//,
  /^e2e-perf\//,
  /^playwright\.perf\.config\.js$/,
  /^\.github\/workflows\/perf-ab\.yml$/,
];
const APP_JS = /^(shared|teacher|teacher-mobile|s)\/.+\.(js|ts)$/;

/** Whether a pull request with these changed files and this diff of its app .js files needs timing, and why. */
export function wanted(files, appDiff) {
  const loading = files.filter(f => LOADING.some(re => re.test(f)));
  if (loading.length) return { run: true, why: 'changes ' + loading.slice(0, 5).join(', ') };
  const lines = appDiff.split('\n').filter(l => /^[+-]\s*(import|export)\b/.test(l) && !/^(\+\+\+|---)/.test(l));
  if (lines.length) return { run: true, why: 'changes ' + lines.length + ' import or export line(s) in app files' };
  return { run: false, why: 'no page-loading file and no import or export line changed' };
}

/** What a page's slow-network rounds are called in the table. */
export const NET_NAME = name => name + ' (slow network)';
const RUN_DIR = /^([ab])(-net)?-(\d+)$/;

/** { page: { a: [ms…], b: [ms…] } } from DIR, in round order; a slow-network round under NET_NAME(page). */
export function readRuns(dir) {
  const rows = {};
  const runs = readdirSync(dir)
    .map(n => RUN_DIR.exec(n))
    .filter(Boolean);
  for (const [run, side, net] of runs.sort((x, y) => Number(x[3]) - Number(y[3]))) {
    for (const f of readdirSync(join(dir, run))) {
      if (!f.endsWith('.json') || f === 'report.json') continue;
      const r = JSON.parse(readFileSync(join(dir, run, f), 'utf-8'));
      if (typeof r.readyMs !== 'number') continue;
      (rows[net ? NET_NAME(r.name) : r.name] ||= { a: [], b: [] })[side].push(r.readyMs);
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

const change = (x, y) => (x && y != null ? Math.round((y / x - 1) * 1000) / 10 : null);

/** One row a page: its runs, the medians and the slowest rounds, and the branch's difference from the base in
    percent for each. */
export function summarize(rows) {
  return Object.keys(rows)
    .sort()
    .map(name => {
      const { a, b } = rows[name];
      const ma = median(a);
      const mb = median(b);
      const xa = a.length ? Math.max(...a) : null;
      const xb = b.length ? Math.max(...b) : null;
      return { name, a, b, ma, mb, pct: change(ma, mb), xa, xb, xpct: change(xa, xb) };
    });
}

/** Why the job fails, or null: the branch slower than the base by more than LIMIT on every page, or a page one side
    drew and the other never did (no comparison is no pass). */
export function verdict(summary, limit = LIMIT) {
  const lost = summary.filter(r => r.a.length && !r.b.length).map(r => r.name);
  if (lost.length) return 'the branch never drew ' + lost.join(', ');
  const unmatched = summary.filter(r => r.b.length && !r.a.length).map(r => r.name);
  if (unmatched.length) return 'the base never drew ' + unmatched.join(', ') + ', so there is nothing to compare';
  const timed = summary.filter(r => r.pct != null);
  if (timed.length && timed.every(r => r.pct > limit))
    return `slower than the base by more than ${limit}% on every page`;
  return null;
}

/** The pull request comment. `instrument`: the speed spec's files the pull request changes (instrumentChanges). */
export function comment(summary, a, b, why, instrument = []) {
  const sign = p => (p == null ? '' : (p > 0 ? '+' : '') + p + '%');
  const rounds = Math.max(0, ...summary.map(r => Math.max(r.a.length, r.b.length)));
  const lines = [
    MARK,
    '## Speed, same machine',
    '',
    `Ready ms, median of ${rounds} rounds alternating base and branch on one runner at a quarter-speed CPU, and the slowest round; a page marked slow network is a cold load at Fast 3G's speed instead (base \`${a.slice(0, 9)}\`, branch \`${b.slice(0, 9)}\`). Main against itself this way moves about ±5%.`,
    '',
    '| Page | Base | Branch | Difference | Slowest base | Slowest branch | Difference |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...summary.map(
      r =>
        `| ${r.name} | ${r.ma ?? 'none'} | ${r.mb ?? 'none'} | ${sign(r.pct)} | ${r.xa ?? 'none'} | ${r.xb ?? 'none'} | ${sign(r.xpct)} |`,
    ),
    '',
    why ? `**Fails:** ${why}.` : `Passes: not slower than the base by more than ${LIMIT}% on every page.`,
    '',
    ...(instrument.length
      ? [
          `**This pull request changes how pages are timed** (${instrument.map(f => '`' + f + '`').join(', ')}). Both sides here ran the branch's copy, so they are compared fairly with each other, but these numbers do not line up with earlier comments or with main's trend (Speed, perf.yml).`,
          '',
        ]
      : []),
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

/** The speed spec's files, which `run` copies from the branch's checkout into the base's. */
export const INSTRUMENT = ['e2e-perf/speed.spec.js', 'playwright.perf.config.js'];

/** `run`'s options from its arguments after A B DIR. */
export function runOptions(args) {
  const o = { rounds: 20, grep: null, netGrep: 'Phone grade tab|Student page', net: 'fast3g', cpu: 4, port: 8349 };
  for (let i = 0; i < args.length; i += 2) {
    const [k, v] = [args[i], args[i + 1]];
    if (v === undefined) throw new Error(`${k} needs a value`);
    if (k === '--rounds') o.rounds = Number(v);
    else if (k === '--grep') o.grep = v;
    else if (k === '--net-grep') o.netGrep = v;
    else if (k === '--net') o.net = v === 'none' ? null : v;
    else if (k === '--cpu') o.cpu = Number(v);
    else if (k === '--port') o.port = Number(v);
    else if (k === '--builds') o.builds = buildsOf(v);
    else throw new Error('unknown option ' + k);
  }
  if (!(o.rounds > 0)) throw new Error('--rounds must be a number above 0');
  return o;
}

/** `--builds`' value as each side's FV_BUILD ('' is the Vite build): 'old,vite' gives { a: 'old', b: '' }. */
function buildsOf(v) {
  const sides = v.split(',');
  if (sides.length !== 2 || !sides.every(x => x === 'old' || x === 'vite'))
    throw new Error('--builds takes two builds, each old or vite, as old,vite');
  return { a: sides[0] === 'vite' ? '' : 'old', b: sides[1] === 'vite' ? '' : 'old' };
}

/** The timed runs `run` makes, in order: [{ side, mode, round, env, grep, dir }]. */
export function plannedRuns(o) {
  const out = [];
  for (let i = 1; i <= o.rounds; i++) {
    for (const side of ['a', 'b'])
      out.push({ side, mode: 'cpu', round: i, env: { PERF_CPU: String(o.cpu) }, grep: o.grep, dir: `${side}-${i}` });
    if (o.net)
      for (const side of ['a', 'b'])
        out.push({ side, mode: 'net', round: i, env: { PERF_NET: o.net }, grep: o.netGrep, dir: `${side}-net-${i}` });
  }
  // --builds: each side's runs also name its build.
  return o.builds ? out.map(r => ({ ...r, env: { ...r.env, FV_BUILD: o.builds[r.side] } })) : out;
}

/** The speed spec's files that differ between commits A and B (git diff in `cwd`); none when git cannot tell. */
export function instrumentChanges(a, b, cwd = process.cwd()) {
  try {
    // git's own complaint is not shown: `report DIR old vite OUT` names builds, not commits.
    const quiet = /** @type {const} */ ({ cwd, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] });
    return execFileSync('git', ['diff', '--name-only', a, b, '--', ...INSTRUMENT], quiet)
      .split('\n')
      .filter(Boolean);
  } catch {
    return [];
  }
}

/** Runs `fn` with the branch's speed spec copied into the base's checkout, then puts the base's own files back (or
    takes them away again if the base had none), so a local run leaves the base checkout as it found it. */
export function withInstrument(a, b, fn) {
  const kept = INSTRUMENT.map(f => [f, existsSync(join(a, f)) ? readFileSync(join(a, f)) : null]);
  try {
    for (const f of INSTRUMENT) copyFileSync(join(b, f), join(a, f));
    return fn();
  } finally {
    for (const [f, text] of kept) {
      if (text === null) rmSync(join(a, f), { force: true });
      else writeFileSync(join(a, f), text);
    }
  }
}

function runRounds(a, b, dir, o) {
  // One checkout given twice (the two builds of one commit) already has the one speed spec.
  if (a === b) timeRounds(a, b, dir, o);
  else withInstrument(a, b, () => timeRounds(a, b, dir, o));
}

function timeRounds(a, b, dir, o) {
  mkdirSync(dir, { recursive: true });
  for (const r of plannedRuns(o)) {
    const cwd = r.side === 'a' ? a : b;
    const args = ['playwright', 'test', '--config=playwright.perf.config.js', '--reporter=line'];
    if (r.grep) args.push('--grep', r.grep);
    const env = { ...process.env, PERF_CPU: '', PERF_NET: '', ...r.env, PORT: String(o.port) };
    const perf = join(cwd, 'test-results', 'perf');
    rmSync(perf, { recursive: true, force: true });
    const res = spawnSync('npx', args, { cwd, env, encoding: 'utf-8', maxBuffer: 1 << 28 });
    writeFileSync(join(dir, r.dir + '.log'), (res.stdout || '') + (res.stderr || ''));
    mkdirSync(join(dir, r.dir), { recursive: true });
    const files = existsSync(perf) ? readdirSync(perf).filter(f => f.endsWith('.json') && f !== 'report.json') : [];
    for (const f of files) copyFileSync(join(perf, f), join(dir, r.dir, f));
    const tag = `${r.dir} (${r.mode})`;
    console.log(
      res.status === 0 ? `${tag}: ${files.length} page(s)` : `::warning::${tag} had a failure (log beside it)`,
    );
  }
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
  } else if (cmd === 'run') {
    const [a, b, dir, ...rest] = args;
    if (!a || !b || !dir) {
      console.error('usage: perf-ab.mjs run A B DIR [options]');
      process.exit(2);
    }
    runRounds(resolve(a), resolve(b), resolve(dir), runOptions(rest));
  } else if (cmd === 'report') {
    const [dir, a, b, out] = args;
    const summary = summarize(readRuns(dir));
    const why = verdict(summary);
    writeFileSync(out, comment(summary, a, b, why, instrumentChanges(a, b)));
    console.log('slower=' + !!why);
  } else {
    console.error('usage: perf-ab.mjs wanted BASE HEAD | run A B DIR [options] | report DIR A B OUT');
    process.exit(2);
  }
}
