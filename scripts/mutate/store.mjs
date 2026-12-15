// scripts/mutate/store.mjs: where a mutation run (scripts/mutate.mjs) keeps its results, as it goes.
//
// A run's folder (--out) holds run.json (what was asked: the file's text by its hash, the test files, the shard and
// the part of the file, and how many mutants that comes to) and results.jsonl (one line a mutant, added the moment
// the mutant is done). A run stopped part way loses nothing: run again with the same --out and it carries on with
// the mutants not yet done. A run of other text or options in that folder is refused rather than mixed in; --fresh
// starts it over. The report (report.md, report.json, summary.md) is written from these two files, by the run when
// it ends or by --merge from one folder or several (a stopped run, or GitHub's shards).
//
// Why: the first full local run was stopped after 2,500 of 4,295 mutants (Dec 10 2026) and its survivors were lost,
// since the report was written only at the end.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const RUN_FILE = 'run.json';
export const RESULTS_FILE = 'results.jsonl';

/** "k/n" as { k, n }: the k-th of n shards. */
export function parseShard(s) {
  const [k, n] = String(s).split('/').map(Number);
  if (!(Number.isInteger(k) && Number.isInteger(n) && n >= 1 && k >= 1 && k <= n))
    throw new Error('--shard takes k/n, 1 <= k <= n');
  return { k, n };
}

/** Every n-th mutant from the k-th, so each shard gets a fair share of the slow parts of the file. */
export function shardOf(mutants, shard) {
  if (!shard) return mutants;
  return mutants.filter(m => (m.id - 1) % shard.n === shard.k - 1);
}

/** A short fingerprint of the file's text: mutant ids hold only for the same text. */
export function textHash(text) {
  return crypto.createHash('sha256').update(text).digest('hex').slice(0, 16);
}

/** What makes two runs the same run: everything that decides which mutants there are and what they run against. */
const keyOf = run =>
  JSON.stringify([
    run.file,
    run.hash,
    run.tests,
    run.shard || null,
    run.lines || null,
    run.ids || null,
    run.recheck || null,
  ]);

/** The results in a folder, by id; a line cut short by a stop part way through writing is dropped. */
function readResults(dir) {
  const file = path.join(dir, RESULTS_FILE);
  const done = new Map();
  if (!fs.existsSync(file)) return done;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      const r = JSON.parse(line);
      if (Number.isInteger(r.id)) done.set(r.id, r);
    } catch {
      /* the last line, half written when the run was stopped */
    }
  }
  return done;
}

/**
 * Start a run in `out`, or carry on the one there. `run` is { file, hash, tests, shard, lines, ids, recheck, count }.
 * Returns { done, add, update }: the results already in the folder by id, a function that adds one result to disk at
 * once, and one that records more about the run (the test files used, those left out, the minutes taken).
 */
export function openRun(out, run, { fresh = false } = {}) {
  fs.mkdirSync(out, { recursive: true });
  const runFile = path.join(out, RUN_FILE);
  const resultsFile = path.join(out, RESULTS_FILE);
  if (fresh) for (const f of [runFile, resultsFile]) fs.rmSync(f, { force: true });
  let saved = { ...run, minutes: 0 };
  if (fs.existsSync(runFile)) {
    const earlier = JSON.parse(fs.readFileSync(runFile, 'utf8'));
    if (keyOf(earlier) !== keyOf(run))
      throw new Error(
        `${out} holds a run of other text or options (${earlier.file} ${earlier.hash}, ` +
          `shard ${earlier.shard ? earlier.shard.k + '/' + earlier.shard.n : 'none'}); ` +
          'add --fresh to start over there, or give another --out.',
      );
    saved = { ...earlier, ...run, minutes: earlier.minutes || 0 };
  }
  // A stop part way through a line leaves it without its newline: cut it, so the next result starts a line of its own.
  if (fs.existsSync(resultsFile)) {
    const text = fs.readFileSync(resultsFile, 'utf8');
    if (text && !text.endsWith('\n')) fs.writeFileSync(resultsFile, text.slice(0, text.lastIndexOf('\n') + 1));
  }
  const done = readResults(out);
  const save = () => fs.writeFileSync(runFile, JSON.stringify(saved, null, 1) + '\n');
  save();
  return {
    done,
    run: saved,
    add(result) {
      fs.appendFileSync(resultsFile, JSON.stringify(result) + '\n');
      done.set(result.id, result);
    },
    update(more) {
      saved = { ...saved, ...more };
      save();
    },
  };
}

/** One folder's run and its results in id order. */
export function readRun(dir) {
  const runFile = path.join(dir, RUN_FILE);
  if (!fs.existsSync(runFile)) throw new Error(`${dir} has no ${RUN_FILE}: not a mutation run's folder`);
  const run = JSON.parse(fs.readFileSync(runFile, 'utf8'));
  const results = [...readResults(dir).values()].sort((a, b) => a.id - b.id);
  return { run, results };
}

/** How many mutants each shard was asked for, by shard; the most, if one shard's folder appears twice. */
function expectedByShard(parts) {
  const by = new Map();
  for (const p of parts) {
    const k = JSON.stringify(p.run.shard || null);
    by.set(k, Math.max(by.get(k) || 0, p.run.count || 0));
  }
  return by;
}

/**
 * Several folders' results as one report's: the shards of one run (or one stopped run alone). They must be of the
 * same text and test files; a mutant in two folders counts once. `expected` is how many mutants the folders were
 * asked for, so a report can say it is partial.
 */
export function mergeRuns(dirs) {
  if (!dirs.length) throw new Error('--merge needs the folder of each run or shard');
  const parts = [...new Set(dirs.map(d => path.resolve(d)))].map(readRun);
  const kinds = new Set(parts.map(p => JSON.stringify([p.run.file, p.run.hash, p.run.tests])));
  if (kinds.size > 1)
    throw new Error('The folders ran on different text or test files: ' + parts.map(p => p.run.hash).join(', '));
  const byId = new Map();
  for (const p of parts) for (const r of p.results) byId.set(r.id, r);
  const results = [...byId.values()].sort((a, b) => a.id - b.id);
  const first = parts[0].run;
  const meta = {
    file: first.file,
    commit: first.commit,
    tests: [...new Set(parts.flatMap(p => p.run.used || p.run.tests))].sort(),
    left: [...new Set(parts.flatMap(p => p.run.left || []))].sort(),
    workers: parts.reduce((t, p) => t + (p.run.workers || 0), 0),
    minutes: Math.max(...parts.map(p => p.run.minutes || 0)),
    // Asked for: each shard once, though it ran twice (a re-run beside the first).
    expected: [...expectedByShard(parts).values()].reduce((t, n) => t + n, 0),
    parts: parts.length,
  };
  return { results, meta };
}
