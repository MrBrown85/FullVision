// scripts/strict-ratchet.mjs — per-file strict type-check baseline.
//
// New files, and files that already pass `tsc --strict`, must stay clean; every
// other file may only improve, and its entry must follow it down.
// tests/strict-baseline/<path>.json holds { "errors": N } for each app file
// with strict errors today, one small file per source file, so two pull
// requests never edit the same lines
// (docs/decisions/2026-12-01-conflict-proof-shared-files.md).
//
//   node scripts/strict-ratchet.mjs           fail on a file over its baseline,
//                                             with errors and no entry, or under
//                                             its baseline (lower it with --update)
//   node scripts/strict-ratchet.mjs --update  lower entries, delete those that
//                                             reach 0; never raises one
//
// Raising an entry is by hand, with a reason in the pull request.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { appJsFiles } from './debt-counts.mjs';
import { DIRS, EXEMPT } from './typecheck-ratchet.mjs';
import { isCodeFile } from './source-code.mjs';

export const BASELINE_DIR = 'tests/strict-baseline';
const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..');

/* Errors per file from tsc's output. Each error starts a line `path(line,col): error TS…`;
   continuation lines are indented and carry no path, so they are not counted. */
export function countByFile(output) {
  const counts = {};
  for (const line of output.split('\n')) {
    const m = /^(.+?)\(\d+,\d+\): error TS\d+/.exec(line);
    if (m) counts[m[1]] = (counts[m[1]] || 0) + 1;
  }
  return counts;
}

/* Failure messages. baseline and counts are { file: n }; only `files` (the app's files) are judged
   for new errors. Every entry must also match its file's count: one left above it is room for
   errors to come back unseen, so a fall fails too until --update lowers the entry. */
export function check(baseline, counts, files) {
  const out = [];
  for (const f of files) {
    const now = counts[f] || 0;
    if (f in baseline) {
      if (now > baseline[f]) {
        out.push(`${f} has ${now} strict type errors; its baseline allows ${baseline[f]}. Fix the new ones.`);
      }
    } else if (now > 0) {
      out.push(
        `${f} has ${now} strict type error${now === 1 ? '' : 's'} and no baseline entry. New and clean files must pass strict.`,
      );
    }
  }
  const app = new Set(files);
  for (const [f, was] of Object.entries(baseline)) {
    const now = counts[f] || 0; // as lowered() reads it, so --update always clears the failure
    if (now >= was) continue;
    const why = !app.has(f)
      ? 'is gone'
      : now === 0
        ? 'passes strict now'
        : `fell to ${now} strict type error${now === 1 ? '' : 's'}`;
    out.push(`${f} ${why}; its baseline still allows ${was}. Run: node scripts/strict-ratchet.mjs --update`);
  }
  return out;
}

/* The baseline after --update: entries lowered to today's count, dropped at 0, never raised or added. */
export function lowered(baseline, counts) {
  const next = {};
  for (const [f, was] of Object.entries(baseline)) {
    const now = Math.min(was, counts[f] || 0);
    if (now > 0) next[f] = now;
  }
  return next;
}

export function readBaseline(root = ROOT) {
  const dir = path.join(root, BASELINE_DIR);
  const out = {};
  const walk = d => {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.json')) {
        const rel = path.relative(dir, p).slice(0, -'.json'.length);
        out[rel] = JSON.parse(fs.readFileSync(p, 'utf8')).errors;
      }
    }
  };
  walk(dir);
  return out;
}

function writeEntry(dir, f, n) {
  const p = path.join(dir, f + '.json');
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify({ errors: n }, null, 2) + '\n');
}

/* Writes only the entries that changed, so an update touches only the files it is about. */
export function writeBaseline(next, old, root = ROOT) {
  const dir = path.join(root, BASELINE_DIR);
  for (const f of Object.keys(old)) {
    if (!(f in next)) fs.rmSync(path.join(dir, f + '.json'), { force: true });
    else if (next[f] !== old[f]) writeEntry(dir, f, next[f]);
  }
  for (const f of Object.keys(next)) if (!(f in old)) writeEntry(dir, f, next[f]);
}

export function strictOutput(root = ROOT) {
  const tsc = path.join(ROOT, 'node_modules', '.bin', 'tsc');
  if (!fs.existsSync(tsc)) throw new Error(tsc + ' not found: run npm ci first');
  try {
    return execFileSync(tsc, ['-p', 'tsconfig.strict.json', '--noEmit', '--pretty', 'false'], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 1 << 28,
    });
  } catch (e) {
    return String(e.stdout || '');
  }
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const counts = countByFile(strictOutput());
  const baseline = readBaseline();
  if (process.argv.includes('--update')) {
    const next = lowered(baseline, counts);
    writeBaseline(next, baseline);
    console.log(`strict baseline: ${Object.keys(next).length} files (was ${Object.keys(baseline).length}).`);
    process.exit(0);
  }
  // The tracked app files, plus any app file tsc reports (a new one not yet added).
  const isApp = f => isCodeFile(f) && DIRS.some(d => f.startsWith(d + '/')) && !EXEMPT.some(re => re.test(f));
  const files = [...new Set([...appJsFiles(ROOT), ...Object.keys(counts).filter(isApp)])];
  const problems = check(baseline, counts, files);
  if (problems.length) {
    console.error(problems.join('\n'));
    console.error('\nLowered a count? Run: node scripts/strict-ratchet.mjs --update');
    process.exit(1);
  }
  console.log(`strict ratchet ok (${Object.keys(baseline).length} files in the baseline).`);
}
