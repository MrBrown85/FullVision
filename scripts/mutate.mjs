// scripts/mutate.mjs: mutation testing for the grade math. Reports; never gates (docs/testing.md, "Mutation testing").
//
//   npm run mutate                       # shared/calc.ts against the tests in TESTS, report in mutation-report/
//   node scripts/mutate.mjs --file layer/grades/scale.ts   # one file of the live calculator, against LAYER_TESTS
//   node scripts/mutate.mjs --lines 1860-1880 --workers 4
//   node scripts/mutate.mjs --list       # print the mutants and stop
//   node scripts/mutate.mjs --limit 100 --workers 3 --out /tmp/m   # the first 100 mutants only: a quick proof
//   node scripts/mutate.mjs --shard 2/8 --out part2   # every eighth mutant from the second (GitHub's matrix)
//   node scripts/mutate.mjs --out m --merge part1 part2   # folders' results as one report in --out
//   node scripts/mutate.mjs --out m --merge m         # the report of a run that was stopped part way
//   node scripts/mutate.mjs --recheck mutation-report/report.json --tests tests/a.test.js,tests/b.test.js
//                                        # run an earlier report's survivors against other test files
//   node scripts/mutate.mjs --ids 12,345 --tests @all-tests.txt
//                                        # chosen mutants (ids from --list) against any test files
//
// It plants one small bug at a time in shared/calc.ts, or the --file asked for (scripts/mutate/mutants.mjs has the fixed list: a boundary
// moved, an operator swapped, a condition negated, a constant moved by one, a return emptied) and runs the tests on
// the changed text. A mutant some test fails on is killed; one every test passes on survived, and marks a rule no
// test protects.
//
// Results are kept as they go (scripts/mutate/store.mjs): each mutant's line is on disk the moment it is done, and a
// run stopped part way carries on where it stopped when run again with the same --out (--fresh starts over).
//
// How the tests get the changed text: tests/setup.js imports shared/calc.ts (an ES module), so the mutation run's
// vitest settings (scripts/mutate/vitest.config.mjs) load the mutant's text in its place, and each worker drops its
// copy of the file before a mutant; scripts/mutate/setup.mjs hands it to a test that reads the file's text. Neither
// the app nor the ordinary test run changes.
//
// Speed: a coverage pass first runs each test file once on calc.js with a probe in every function, and records which
// functions it reached. A mutant then runs only the files that reached its function, fastest first, and stops at the
// first failure. Workers are child processes, each with one vitest kept open; a mutant that runs past its time limit
// (an endless loop) has its worker stopped and counts as caught (timeout), as Stryker counts it.
//
// Why not Stryker (tried first, @stryker-mutator/core 10.1.1 with the vitest runner, Dec 10 2026): it ran once
// TypeScript 7's missing JS API (ts.parseConfigFileTextToJson) was sidestepped and vitest.related turned off, but
// calc.js is loaded by the setup file for every test file, not imported, so Stryker marked 89% of its mutants
// "static" and planned each against every test in one single-threaded runner: about 58 s a mutant, some 16 hours
// for the file's 6,887. With ignoreStatic it would have skipped those 89%.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fork, execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { listMutants, applyMutant, instrument, parse } from './mutate/mutants.mjs';
import { renderReport, renderSummary, score, context } from './mutate/report.mjs';
import { readCode } from './source-code.mjs';
import { parseShard, shardOf, textHash, openRun, mergeRuns } from './mutate/store.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SELF = fileURLToPath(import.meta.url);
const CALC = 'shared/calc.ts';

/*
 * The test files a mutant is run against: the ones written to check the grade math, read through calc.js's own
 * functions (course %, letters, levels, Missing and Excused, points, year to date, returned-only, overrides, the
 * golden classes). Every other test file loads calc.js too but tests screens built on it; they add run time, not
 * a fairer answer.
 */
export const TESTS = [
  'tests/calc.test.js',
  'tests/calc-advanced.test.js',
  'tests/calc-integration.test.js',
  'tests/calc-score-reader.test.js',
  'tests/bc-rules.test.js',
  'tests/golden-grades.test.js',
  'tests/score-out-of-golden.test.js',
  'tests/quiz-corrections-golden.test.js',
  'tests/quiz-overrides-golden.test.js',
  'tests/letter.test.js',
  'tests/level.test.js',
  'tests/level-readings-outside-calc.test.js',
  'tests/grade.test.js',
  'tests/math.test.js',
  'tests/math-audit.test.js',
  'tests/points.test.js',
  'tests/points-own-total-reading.test.js',
  'tests/points-scale-draft.test.js',
  'tests/points-total-reads.test.js',
  'tests/round-whole-percent.test.js',
  'tests/rubric-scale.test.js',
  'tests/category.test.js',
  'tests/zero-weight-category-proficiency.test.js',
  'tests/folders-count-as-one.test.js',
  'tests/missing-counts-no-level.test.js',
  'tests/missing-labelled.test.js',
  'tests/missing-level-average.test.js',
  'tests/missing-points-proficiency.test.js',
  'tests/recent-score-limit.test.js',
  'tests/year-to-date-reports.test.js',
  'tests/section-override-without-evidence.test.js',
  'tests/only-what-a-piece-measures.test.js',
  'tests/removed-competency-grades.test.js',
  'tests/evidence-order.test.js',
  'tests/evidence-order-made.test.js',
  'tests/left-over-scores-pins.test.js',
  'tests/with-returned-only.test.js',
  'tests/returned-only-fail-closed.test.js',
  'tests/returned-only-overrides.test.js',
  'tests/returned-only-previews.test.js',
  'tests/report-score-seam.test.js',
  'tests/class-results-calc.test.js',
  'tests/student-facing-proficiency.test.js',
  // Each of these is the only grade-math reader of a calc.js function the files above never call (a first full
  // run found them unreached): category shares and group grades, quiz levels, the year's grade line, growth, the
  // report's level steps.
  'tests/assessment.test.js',
  'tests/quiz-level.test.js',
  'tests/quiz-card-fixes.test.js',
  'tests/quiz-to-grade.test.js',
  'tests/student-overview.test.js',
  'tests/student-growth-line.test.js',
  'tests/report.test.js',
];

/* The same for a file of layer/grades/, the calculator the live screens use. The first is worked out on paper; the
   others hold it to what the app gave before, or one screen to another. */
export const LAYER_TESTS = [
  'tests/bc-rules.test.js',
  'tests/one-grade-percents.test.js',
  'tests/new-grade-words-same-as-today.test.js',
  'tests/new-grades-same-as-today.test.js',
  'tests/new-quiz-scores-same-as-today.test.js',
  'tests/student-levels-same-as-teacher.test.js',
];

function parseArgs(argv) {
  const args = {
    file: CALC,
    workers: Math.max(1, Math.min(6, os.availableParallelism() - 1)),
    out: path.join(ROOT, 'mutation-report'),
    lines: null,
    list: false,
    tests: /** @type {string[] | null} */ (null),
    recycle: 150,
    recheck: null,
    skipFailing: false,
    ids: null,
    shard: null,
    merge: null,
    limit: null,
    fresh: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--file') args.file = path.relative(ROOT, path.resolve(argv[++i]));
    else if (a === '--workers') args.workers = Number(argv[++i]);
    else if (a === '--out') args.out = path.resolve(argv[++i]);
    else if (a === '--lines') args.lines = /** @type {[number, number]} */ (argv[++i].split('-').map(Number));
    else if (a === '--tests') {
      const v = argv[++i];
      // A list, or @file with one test file a line.
      args.tests = (v.startsWith('@') ? fs.readFileSync(v.slice(1), 'utf8').split('\n') : v.split(',')).filter(Boolean);
    } else if (a === '--list') args.list = true;
    else if (a === '--skip-failing') args.skipFailing = true;
    else if (a === '--fresh') args.fresh = true;
    else if (a === '--shard') args.shard = parseShard(argv[++i]);
    else if (a === '--limit') args.limit = Number(argv[++i]);
    else if (a === '--merge') {
      args.merge = argv.slice(i + 1).map(d => path.resolve(d));
      break;
    } else if (a === '--ids') args.ids = new Set(argv[++i].split(',').map(Number));
    else if (a === '--recheck') args.recheck = path.resolve(argv[++i]);
    else throw new Error('Unknown option ' + a);
  }
  return { ...args, tests: args.tests ?? (args.file.startsWith('layer/') ? LAYER_TESTS : TESTS) };
}

/* ---------------------------------------------------------------- worker: one vitest, one file at a time */

async function worker() {
  const { createVitest } = await import('vitest/node');
  const vitest = await createVitest({ config: path.join(ROOT, 'scripts/mutate/vitest.config.mjs'), watch: false });
  const project = vitest.getRootProject();
  const textFile = /** @type {string} */ (process.env.FV_MUTATE_TEXT);
  const runFile = async file => {
    const id = path.join(ROOT, file);
    const spec = project.createSpecification(id);
    const started = Date.now();
    const result = await vitest.runTestSpecifications([spec]);
    // The result lists every file this vitest has run, each as last run; read only this one. (Reading them all
    // counted a file that failed on an earlier mutant against every later one.)
    const mine = result.testModules.filter(m => m.moduleId === id);
    const ok = !result.unhandledErrors.length && mine.length === 1 && mine[0].ok();
    return { ok, ms: Date.now() - started };
  };
  // The parent gone (finished, stopped or failed): stop too, never run on alone.
  process.on('disconnect', () => process.exit(0));
  process.on('message', async msg => {
    if (msg.type === 'stop') {
      await vitest.close();
      process.exit(0);
    }
    fs.writeFileSync(textFile, msg.text);
    // What a test that reads the file's text sees: the mutant, as if the change were real, but never the coverage
    // pass's probes, which are not a change to the code.
    fs.writeFileSync(/** @type {string} */ (process.env.FV_MUTATE_READ), msg.read ?? msg.text);
    // Drop vitest's copy of the file, or the next run would be handed the last mutant's text from its cache.
    vitest.invalidateFile(/** @type {string} */ (process.env.FV_MUTATE_TARGET));
    if (msg.type === 'cover') {
      const hitsFile = /** @type {string} */ (process.env.FV_MUTATE_HITS);
      fs.rmSync(hitsFile, { force: true });
      const r = await runFile(msg.file);
      const hits = fs.existsSync(hitsFile) ? JSON.parse(fs.readFileSync(hitsFile, 'utf8')) : null;
      process.send?.({ type: 'covered', file: msg.file, ok: r.ok, ms: r.ms, hits });
      return;
    }
    // A mutant: its files in order, stopping at the first that fails.
    for (const file of msg.files) {
      const r = await runFile(file);
      if (!r.ok) {
        process.send?.({ type: 'result', id: msg.id, status: 'killed', by: file });
        return;
      }
    }
    process.send?.({ type: 'result', id: msg.id, status: 'survived', by: null });
  });
  process.send?.({ type: 'ready' });
}

/* ---------------------------------------------------------------- parent: hand out work, watch the clock */

/** Stop a worker and every process it started (its group), by its own pid. */
function killGroup(child) {
  try {
    if (child.pid) process.kill(-child.pid, 'SIGKILL');
  } catch {
    /* already gone */
  }
}

class Pool {
  constructor(size, scratch, file) {
    this.size = size;
    this.file = file;
    this.scratch = scratch;
    this.slots = [];
  }

  spawn(i) {
    const env = {
      ...process.env,
      TZ: 'America/Vancouver',
      FV_MUTATE_TARGET: path.join(ROOT, this.file),
      FV_MUTATE_TEXT: path.join(this.scratch, `w${i}.js`),
      FV_MUTATE_READ: path.join(this.scratch, `w${i}-read.js`),
      FV_MUTATE_HITS: path.join(this.scratch, `w${i}-hits.json`),
    };
    const original = readCode(path.join(ROOT, this.file));
    fs.writeFileSync(env.FV_MUTATE_TEXT, original);
    fs.writeFileSync(env.FV_MUTATE_READ, original);
    // Its own process group, so a stuck worker is stopped with the test processes it started, and nothing else.
    const child = fork(SELF, ['--worker'], { env, stdio: ['ignore', 'ignore', 'inherit', 'ipc'], detached: true });
    const slot = { i, child, ready: null, done: 0 };
    slot.ready = new Promise((resolve, reject) => {
      child.once('message', m => (m.type === 'ready' ? resolve(undefined) : reject(new Error('worker'))));
      child.once('exit', code => reject(new Error('worker exited ' + code)));
    });
    this.slots[i] = slot;
    return slot;
  }

  async start() {
    // However the run ends, take the workers' process groups with it.
    process.on('exit', () => this.slots.forEach(s => killGroup(s.child)));
    for (let i = 0; i < this.size; i++) this.spawn(i);
    await Promise.all(this.slots.map(s => s.ready));
  }

  /** Send one job to a slot; resolve with its answer, or { timeout: true } after ms, the worker then replaced. */
  ask(slot, msg, ms) {
    return new Promise(resolve => {
      const child = slot.child;
      const onMessage = m => {
        if (m.type === 'result' || m.type === 'covered') finish(m);
      };
      const onExit = () => finish({ crashed: true });
      const timer = setTimeout(() => finish({ timeout: true }), ms);
      const finish = answer => {
        clearTimeout(timer);
        child.off('message', onMessage);
        child.off('exit', onExit);
        resolve(answer);
      };
      child.on('message', onMessage);
      child.on('exit', onExit);
      child.send(msg);
    });
  }

  async replace(slot) {
    const old = slot.child;
    if (old.exitCode === null) {
      killGroup(old);
      await new Promise(r => old.once('exit', r));
    }
    const fresh = this.spawn(slot.i);
    await fresh.ready;
    return fresh;
  }

  /** Run every job through the pool; `job(slot)` is called with a free slot and resolves when done. */
  async each(items, job) {
    let next = 0;
    const lanes = this.slots.map(async (_s, i) => {
      while (next < items.length) {
        const item = items[next++];
        await job(this.slots[i], item);
      }
    });
    await Promise.all(lanes);
  }

  async stop() {
    for (const s of this.slots) if (s.child.exitCode === null) s.child.send({ type: 'stop' });
    await Promise.all(
      this.slots.map(s => (s.child.exitCode === null ? new Promise(r => s.child.once('exit', r)) : null)),
    );
  }
}

const gitCommit = () => {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
};

/** One folder's results or several folders' (shards, or a stopped run) as one report, written to --out. */
function merge(args) {
  const { results, meta } = mergeRuns(args.merge);
  write(args.out, results, meta);
}

function write(out, results, meta) {
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(
    path.join(out, 'report.json'),
    JSON.stringify({ meta, score: score(results), results }, null, 1) + '\n',
  );
  fs.writeFileSync(path.join(out, 'report.md'), renderReport(results, meta));
  fs.writeFileSync(path.join(out, 'summary.md'), renderSummary(results, meta));
  const s = score(results);
  process.stderr.write(`[mutate] score ${s.caught}/${s.total} (${s.percent}%); report in ${out}/report.md\n`);
}

/** The mutants asked for: the part of the file, chosen ids, one shard, an earlier report's survivors, the first n. */
function selectMutants(args, text) {
  let mutants = listMutants(text, args.lines ? { lines: args.lines } : {});
  if (args.ids) mutants = mutants.filter(m => args.ids.has(m.id));
  mutants = shardOf(mutants, args.shard);
  if (args.recheck) {
    // Only the survivors of an earlier report, matched by place and change (ids hold only for the same text).
    const key = m => `${m.line}:${m.column}:${m.operator}:${m.contextAfter}`;
    const earlier = JSON.parse(fs.readFileSync(args.recheck, 'utf8')).results;
    const missed = new Set(earlier.filter(r => r.status === 'survived' || r.status === 'no-coverage').map(key));
    mutants = mutants.filter(m => missed.has(key({ ...m, ...context(text, m) })));
  }
  if (args.limit) mutants = mutants.slice(0, args.limit);
  return mutants;
}

/**
 * Before any mutant: the coverage pass and the control. Returns { cover, ordered, left }: the functions each test
 * file reached and its time, the files to run fastest first, and those left out (only with --skip-failing).
 */
async function prepare(pool, args, text, log) {
  // Coverage pass: each test file once, on the text with probes, unchanged otherwise. Every file must pass
  // (with --skip-failing, one that does not is left out and named).
  const probed = instrument(text);
  const cover = {};
  const left = [];
  const refuse = (file, why) => {
    if (!args.skipFailing) throw new Error(`${file} ${why}; fix that first.`);
    left.push(file);
    log(`left out ${file}: ${why}`);
  };
  await pool.each(args.tests, async (slot, file) => {
    const a = await pool.ask(slot, { type: 'cover', file, text: probed, read: text }, 10 * 60 * 1000);
    if (a.timeout || a.crashed) await pool.replace(slot);
    if (!a.ok || !a.hits) refuse(file, `does not pass on ${args.file} as it is (or ran without it)`);
    else cover[file] = { ms: a.ms, hits: new Set(a.hits) };
  });
  const reached = new Set(Object.values(cover).flatMap(c => [...c.hits]));
  if (!reached.size) throw new Error('No test reached any function: the changed text never got to the tests.');
  log(`coverage pass done: ${reached.size} functions reached`);

  // Fastest files first, so a mutant most tests catch is caught cheaply.
  const ordered = args.tests.filter(f => cover[f]).sort((a, b) => cover[a].ms - cover[b].ms || a.localeCompare(b));

  // Control: a change that changes nothing (a space at the end of the first line) must survive every file, each
  // file run a second time on a worker that has already run one. A test that fails on any edit to the file (one
  // that compares its text with a stored copy, say) or a worker that fails on a second run would otherwise count
  // every mutant as caught.
  const firstNewline = text.indexOf('\n');
  const same = text.slice(0, firstNewline) + ' ' + text.slice(firstNewline);
  await pool.each(ordered, async (slot, file) => {
    const a = await pool.ask(slot, { type: 'mutant', id: 0, text: same, files: [file] }, 60000 + 3 * cover[file].ms);
    if (a.timeout || a.crashed) await pool.replace(slot);
    if (a.status !== 'survived') {
      refuse(file, `fails when ${args.file} gains a space at the end of a line, so it would catch every mutant`);
      delete cover[file];
    }
  });
  log('control passed: no file fails on a change that changes nothing');
  return { cover, ordered: ordered.filter(f => cover[f]), left };
}

/** One mutant through a free worker: its result, as kept in results.jsonl. */
async function runMutant(pool, slot, m, text, { cover, ordered }, args) {
  const files = ordered.filter(f => m.owner === null || cover[f].hits.has(m.owner));
  const base = { ...m, ...context(text, m) };
  delete base.start;
  delete base.end;
  delete base.owner;
  const changed = applyMutant(text, m);
  try {
    parse(changed);
  } catch {
    // A bug in mutants.mjs, not in the tests: it would count as caught, so it is kept out of the score.
    return { ...base, status: 'invalid', by: null };
  }
  if (!files.length) return { ...base, status: 'no-coverage', by: null };
  const limit = 20000 + 3 * files.reduce((t, f) => t + cover[f].ms, 0);
  let s = pool.slots[slot.i];
  const a = await pool.ask(s, { type: 'mutant', id: m.id, text: changed, files }, limit);
  let result;
  if (a.timeout || a.crashed) {
    // An endless loop, or a test worker that died: caught either way, as Stryker counts them.
    result = { ...base, status: a.timeout ? 'timeout' : 'crashed', by: null };
    s = await pool.replace(s);
  } else result = { ...base, status: a.status, by: a.by };
  // A long-lived vitest grows; start each worker afresh now and then.
  if (++s.done >= args.recycle) await pool.replace(s);
  return result;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.merge) return merge(args);
  const text = readCode(path.join(ROOT, args.file));
  const mutants = selectMutants(args, text);
  if (args.list) {
    for (const m of mutants)
      console.log(`${m.id}\t${m.line}:${m.column}\t${m.operator}\t${m.fn}\t${m.original} → ${m.replacement}`);
    console.log(`${mutants.length} mutants`);
    return;
  }
  const started = Date.now();
  const log = s => process.stderr.write(`[mutate ${((Date.now() - started) / 60000).toFixed(1)}m] ${s}\n`);
  const store = openRun(
    args.out,
    {
      file: args.file,
      hash: textHash(text),
      tests: args.tests,
      shard: args.shard,
      lines: args.lines,
      ids: args.ids && [...args.ids].sort((a, b) => a - b),
      recheck: args.recheck && path.relative(ROOT, args.recheck),
      count: mutants.length,
      commit: gitCommit(),
      workers: args.workers,
    },
    { fresh: args.fresh },
  );
  const earlierMinutes = store.run.minutes;
  const minutes = () => Math.round(earlierMinutes * 10 + (Date.now() - started) / 6000) / 10;
  const todo = mutants.filter(m => !store.done.has(m.id));
  log(
    `${mutants.length} mutants in ${args.file}` +
      (todo.length < mutants.length ? ` (${mutants.length - todo.length} done before, carried on)` : '') +
      `, ${args.tests.length} test files, ${args.workers} workers`,
  );

  if (todo.length) {
    const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-mutate-'));
    const pool = new Pool(args.workers, scratch, args.file);
    await pool.start();
    const plan = await prepare(pool, args, text, log);
    store.update({ used: plan.ordered.slice().sort(), left: plan.left });
    let done = 0;
    await pool.each(todo, async (slot, m) => {
      // On disk the moment it is done: a run stopped here keeps every mutant before it.
      store.add(await runMutant(pool, slot, m, text, plan, args));
      if (++done % 100 === 0) {
        const sc = score([...store.done.values()]);
        log(
          `${store.done.size}/${mutants.length} done, ${sc.caught} caught, ${sc.survived + sc['no-coverage']} missed`,
        );
        store.update({ minutes: minutes() });
      }
    });
    await pool.stop();
    fs.rmSync(scratch, { recursive: true, force: true });
  }
  store.update({ minutes: minutes() });
  const { results, meta } = mergeRuns([args.out]);
  write(args.out, results, meta);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv.includes('--worker')) await worker();
  else
    await main().catch(e => {
      console.error(e.message || e);
      process.exit(1);
    });
}
