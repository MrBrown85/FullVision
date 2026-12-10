// scripts/hotspots.mjs: where debt actually costs time. Debt in a file that
// changes often costs far more than debt in a file nobody touches, so this
// ranks app files by churn x size.
//
//   node scripts/hotspots.mjs [--days 30] [--top 20] [--json]
//
// Churn: commits that touched the file on origin/main in the last --days days.
// Size: the file's current line count. Score: churn x lines.
// Strict errors: what `tsc --strict` raises in the file. Copies: functions in
// the file written out again, word for word, somewhere else in the app.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse, namedFunctions, appJsFiles } from './debt-counts.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Pure: rows [{ file, churn, lines, ... }] -> rows with `score`, best first, at most `top`.
export function rank(rows, top = 20) {
  return rows
    .map(r => ({ ...r, score: r.churn * r.lines }))
    .filter(r => r.score > 0)
    .sort((a, b) => b.score - a.score || a.file.localeCompare(b.file))
    .slice(0, top);
}

// Pure: `git log --name-only --format=` output -> Map of file -> commits touching it.
export function churnFromLog(log) {
  const commits = log.split(/\n\s*\n/);
  const churn = new Map();
  for (const block of commits) {
    for (const f of new Set(
      block
        .split('\n')
        .map(l => l.trim())
        .filter(Boolean),
    )) {
      churn.set(f, (churn.get(f) || 0) + 1);
    }
  }
  return churn;
}

// Pure: tsc output -> Map of file -> error count.
export function strictByFile(output) {
  const m = new Map();
  for (const line of output.split('\n')) {
    const hit = /^(.+?)\(\d+,\d+\): error TS\d+/.exec(line);
    if (hit) m.set(hit[1], (m.get(hit[1]) || 0) + 1);
  }
  return m;
}

function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
}

function strictOutput() {
  const tsc = path.join(ROOT, 'node_modules', '.bin', 'tsc');
  if (!fs.existsSync(tsc)) throw new Error(tsc + ' not found: run npm ci first');
  try {
    return execFileSync(tsc, ['-p', 'tsconfig.json', '--noEmit', '--strict'], {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 1 << 28,
    });
  } catch (e) {
    return String(e.stdout || '');
  }
}

function collect(days) {
  const files = appJsFiles(ROOT);
  const log = git(['log', 'origin/main', `--since=${days}.days.ago`, '--name-only', '--format=%x00%h']).replace(
    /\0[0-9a-f]+\n/g,
    '\n\n',
  );
  const churn = churnFromLog(log);
  const strict = strictByFile(strictOutput());
  const perFile = new Map();
  const seen = new Map();
  for (const f of files) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    let fns = [];
    try {
      fns = namedFunctions(parse(src));
    } catch {
      // A file that does not parse has no counted functions.
    }
    perFile.set(f, fns);
    for (const fn of fns) seen.set(fn.key, (seen.get(fn.key) || 0) + 1);
  }
  return files.map(f => {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    return {
      file: f,
      churn: churn.get(f) || 0,
      lines: src.split('\n').length,
      strict: strict.get(f) || 0,
      copies: perFile.get(f).filter(fn => seen.get(fn.key) > 1).length,
    };
  });
}

function table(rows, days) {
  const head = `Score = commits on origin/main in the last ${days} days x current lines. Higher costs more time.`;
  const cols = ['score', 'churn', 'lines', 'strict', 'copies'];
  const w = Object.fromEntries(cols.map(c => [c, Math.max(c.length, ...rows.map(r => String(r[c]).length))]));
  const line = r => cols.map(c => String(r[c]).padStart(w[c])).join('  ') + '  ' + r.file;
  return [
    head,
    line({ score: 'score', churn: 'churn', lines: 'lines', strict: 'strict', copies: 'copies', file: 'file' }),
    ...rows.map(line),
  ].join('\n');
}

function main(argv) {
  const opt = { days: 30, top: 20, json: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--days') opt.days = Number(argv[++i]);
    else if (argv[i] === '--top') opt.top = Number(argv[++i]);
    else if (argv[i] === '--json') opt.json = true;
    else throw new Error('Unknown option ' + argv[i]);
  }
  if (!(opt.days > 0) || !(opt.top > 0)) throw new Error('--days and --top must be positive numbers');
  const rows = rank(collect(opt.days), opt.top);
  console.log(opt.json ? JSON.stringify(rows, null, 2) : table(rows, opt.days));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
