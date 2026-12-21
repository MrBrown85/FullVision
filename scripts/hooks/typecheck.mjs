// scripts/hooks/typecheck.mjs: type checking as you go (docs/testing.md, "Hooks").
//
// The same check CI's "Check types" step runs (`tsc -p tsconfig.json`, then
// scripts/typecheck-ratchet.mjs), run at two moments so a type error is
// found when it is made, not on GitHub:
//
//   1. After every edit a Claude session makes to a file the type check
//      reads (Claude Code's PostToolUse hook, .claude/settings.json). A
//      failure goes back to the session as the edit's result, to fix before
//      moving on.
//   2. Before every commit that stages such a file, whoever or whatever makes
//      it (.githooks/pre-commit, turned on by `npm install`). A failure stops
//      the commit.
//
// A file of the rebuild (app/, data-api/, features/, ui/) gets that code's own
// rules instead, all but unused code (scripts/new-code/check.mjs --fast,
// docs/new-code.md).
//
// The whole check takes under a second (TypeScript 7). Any error inside this
// script lets the edit or commit through: a broken hook must never stop all
// work, and CI still checks every pull request.

import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const MAX_LINES = 40;

/** True when `file` (relative to the repo root, / separators) is read by the type check. */
export function watched(file) {
  const f = String(file || '').replace(/\\/g, '/');
  if (f === 'tsconfig.json') return true;
  if (/^types\/.*\.d\.ts$/.test(f)) return true;
  return /^(shared|teacher|teacher-mobile|s)\/.*\.(js|ts)$/.test(f) && !f.endsWith('.d.ts');
}

/** True when `file` is the rebuild's code, or a setting its rules are read from. */
export function watchedNew(file) {
  const f = String(file || '').replace(/\\/g, '/');
  if (/^(\.oxlintrc|\.stylelintrc|tsconfig\.new-code|tsconfig\.model)\.json$/.test(f)) return true;
  return /^(app|data-api|features|ui|scripts\/new-code)\//.test(f);
}

/** Run the rebuild's fast rules in `root`. Returns '' when clean, else what failed. Null if it can't run. */
export function checkNew(root) {
  if (!existsSync(path.join(root, 'node_modules/.bin/oxlint'))) return null;
  const run = spawnSync(process.execPath, ['scripts/new-code/check.mjs', '--fast'], { cwd: root, encoding: 'utf8' });
  if (run.error || run.status === 0) return '';
  return trimmed((run.stdout || '') + (run.stderr || ''));
}

/** The repo checkout that holds `absFile` (a worktree is its own root), or null. */
export function repoRoot(absFile) {
  try {
    return execFileSync('git', ['-C', path.dirname(absFile), 'rev-parse', '--show-toplevel'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

/** tsc for `root`: its own node_modules, else the main checkout's. Null if neither has one. */
export function findTsc(root, fallbackRoot) {
  for (const dir of [root, fallbackRoot]) {
    if (!dir) continue;
    const bin = path.join(dir, 'node_modules', '.bin', 'tsc');
    if (existsSync(bin)) return bin;
  }
  return null;
}

/** The first MAX_LINES lines of `text`, with a count of the rest. */
export function trimmed(text) {
  const lines = String(text || '')
    .trim()
    .split('\n');
  if (lines.length <= MAX_LINES) return lines.join('\n');
  return lines.slice(0, MAX_LINES).join('\n') + `\n… and ${lines.length - MAX_LINES} more lines.`;
}

/** Run the type check in `root`. Returns '' when clean, else what failed. Null if it can't run. */
export function check(root, fallbackRoot) {
  const tsc = findTsc(root, fallbackRoot);
  if (!tsc) return null;
  const out = [];
  const types = spawnSync(tsc, ['-p', 'tsconfig.json', '--pretty', 'false'], { cwd: root, encoding: 'utf8' });
  if (types.error) return null;
  if (types.status !== 0) out.push((types.stdout || '') + (types.stderr || ''));
  const ratchet = spawnSync(process.execPath, ['scripts/typecheck-ratchet.mjs'], { cwd: root, encoding: 'utf8' });
  if (!ratchet.error && ratchet.status !== 0) out.push((ratchet.stdout || '') + (ratchet.stderr || ''));
  return trimmed(out.join('\n'));
}

/** After an edit: the message for the session, or '' when there is nothing to say. */
export function afterEdit(input, { root, fallbackRoot, run = check, runNew = checkNew } = {}) {
  const file = input && input.tool_input && (input.tool_input.file_path || input.tool_input.notebook_path);
  if (!file || !root) return '';
  const rel = path.relative(root, path.resolve(file)).split(path.sep).join('/');
  if (rel.startsWith('..')) return '';
  if (watchedNew(rel)) {
    const broken = runNew(root);
    if (!broken) return '';
    return `The rebuild's code rules failed after editing ${rel} (npm run check:new).\nFix these before moving on.\n\n${broken}`;
  }
  if (!watched(rel)) return '';
  const problems = run(root, fallbackRoot);
  if (!problems) return '';
  return (
    `Type check failed after editing ${rel} (npm run typecheck and npm run typecheck:ratchet, as CI runs them).\n` +
    'Fix these before moving on. If the change is half done (a new file without its // @ts-check line, say), ' +
    'finish it; the check runs again after your next edit.\n\n' +
    problems
  );
}

/** Before a commit: the message that stops it, or '' to let it through. */
export function beforeCommit(staged, { root, run = check, runNew = checkNew } = {}) {
  if (!root) return '';
  const broken = staged.some(watchedNew) && runNew(root);
  if (broken) return `Commit stopped: the rebuild's code rules failed (npm run check:new).\n\n${broken}`;
  if (!staged.some(watched)) return '';
  const problems = run(root, null);
  if (!problems) return '';
  return (
    'Commit stopped: the type check failed (npm run typecheck and npm run typecheck:ratchet, as CI runs them).\n' +
    'Fix the errors below and commit again.\n\n' +
    problems
  );
}

function main() {
  if (process.argv.includes('--pre-commit')) {
    const root = repoRoot(path.join(process.cwd(), 'x'));
    const staged = execFileSync('git', ['diff', '--cached', '--name-only', '--diff-filter=ACMRD'], {
      cwd: root || process.cwd(),
      encoding: 'utf8',
    })
      .split('\n')
      .filter(Boolean);
    const message = beforeCommit(staged, { root });
    if (message) {
      process.stderr.write(message + '\n');
      process.exit(1);
    }
    return;
  }
  const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
  const file = input.tool_input && (input.tool_input.file_path || input.tool_input.notebook_path);
  if (!file) return;
  const message = afterEdit(input, {
    root: repoRoot(path.resolve(file)),
    fallbackRoot: process.env.CLAUDE_PROJECT_DIR,
  });
  if (message) {
    // Exit code 2: Claude Code hands stderr back to the session.
    process.stderr.write(message + '\n');
    process.exit(2);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  try {
    main();
  } catch {
    process.exit(0);
  }
}
