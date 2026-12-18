// scripts/modules/types-check.mjs: the CALLER_TYPES check for convert.mjs --survey --types. A converted file's
// declaration points at the module's real types (declarations.mjs), and those can be stricter than what its
// callers were checked against: shared/grader.ts raised about 25 errors in its callers that way (#2575). This runs
// the type check CI runs (tsconfig.json, strict since #2785) on a copy of the app with the conversion written in,
// and names each file whose error count rises.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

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

const COPY = ['tsconfig.json', 'types', 'shared', 'teacher', 'teacher-mobile', 's'];

/** The repo's tsc: in its node_modules, or a folder above it (a worktree inside the main checkout). */
function tscOf(root) {
  for (let dir = root; ; dir = path.dirname(dir)) {
    const tsc = path.join(dir, 'node_modules', '.bin', 'tsc');
    if (fs.existsSync(tsc)) return tsc;
    if (path.dirname(dir) === dir) throw new Error(`no node_modules/.bin/tsc in ${root} or above it: run npm ci`);
  }
}

/* tsc exits 2 when it finds errors: that is a result, not a failure. Anything else is. */
function tscCounts(root, tmp, config) {
  let out;
  try {
    out = execFileSync(tscOf(root), ['-p', config, '--noEmit', '--pretty', 'false'], {
      cwd: tmp,
      encoding: 'utf8',
      maxBuffer: 1 << 28,
    });
  } catch (e) {
    if (typeof e.stdout !== 'string' || !/error TS\d+/.test(e.stdout)) throw e;
    out = e.stdout;
  }
  return countByFile(out);
}

const counts = (root, tmp) => tscCounts(root, tmp, 'tsconfig.json');

/** What rose from `base` to `now`: one 'file (+n)' each. */
function rises(base, now) {
  const out = [];
  for (const [f, n] of Object.entries(now)) if (n > (base[f] || 0)) out.push(`${f} (+${n - (base[f] || 0)})`);
  return out;
}

/**
 * The type errors each conversion raises. `root` is the working tree; `tries` is [{ rel, edits }], edits a Map of
 * path → new text. Returns Map rel → [rises], empty for a file whose conversion raises none. All the conversions
 * are tried together first; only when that raises errors is each tried alone.
 */
export function typeRises(root, tries) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-types-'));
  try {
    for (const name of COPY)
      if (fs.existsSync(path.join(root, name)))
        fs.cpSync(path.join(root, name), path.join(tmp, name), { recursive: true });
    const write = edits => {
      const was = new Map();
      for (const [rel, text] of edits) {
        const p = path.join(tmp, rel);
        was.set(rel, fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null);
        fs.mkdirSync(path.dirname(p), { recursive: true });
        fs.writeFileSync(p, text);
      }
      return () => {
        for (const [rel, text] of was)
          if (text === null) fs.rmSync(path.join(tmp, rel));
          else fs.writeFileSync(path.join(tmp, rel), text);
      };
    };
    const base = counts(root, tmp);
    const all = new Map(tries.flatMap(t => [...t.edits].filter(([rel]) => !rel.endsWith('.html'))));
    const undo = write(all);
    const together = rises(base, counts(root, tmp));
    undo();
    const out = new Map(tries.map(t => [t.rel, []]));
    if (!together.length) return out;
    for (const t of tries) {
      const back = write(new Map([...t.edits].filter(([rel]) => !rel.endsWith('.html'))));
      out.set(t.rel, rises(base, counts(root, tmp)));
      back();
    }
    return out;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
