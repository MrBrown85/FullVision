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
//   2. After every shell command a Claude session runs, for whatever it left
//      changed: a script can edit a file as well as the edit tools can. The
//      check runs once for each state of the changed files, not once a command.
//   3. Before every commit that stages such a file, whoever or whatever makes
//      it (.githooks/pre-commit, turned on by `npm install`). A failure stops
//      the commit.
//
// A file of the rebuild (app/, data-api/, features/, ui/) gets that code's own
// rules instead, all but unused code (scripts/new-code/check.mjs --fast,
// docs/new-code.md). The apps' Swift gets Apple's formatter and SwiftLint
// (ios/lint.sh).
//
// The whole check takes under a second (TypeScript 7). Any error inside this
// script lets the edit or commit through: a broken hook must never stop all
// work, and CI still checks every pull request.

import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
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

/** True when `file` is the rebuild's code, a page's list of ticks, or a setting its rules are read from. */
export function watchedNew(file) {
  const f = String(file || '').replace(/\\/g, '/');
  if (/^(\.oxlintrc|\.stylelintrc|tsconfig\.new-code|tsconfig\.model)\.json$/.test(f)) return true;
  return /^((app|data-api|features|ui|scripts\/new-code)\/|docs\/plans\/(.*-parity\.md|ticks-owed\.json)$)/.test(f);
}

/** True when `file` is the apps' Swift, or a setting its checks are read from. */
export function watchedSwift(file) {
  const f = String(file || '').replace(/\\/g, '/');
  return /^ios\/(.*\.swift|\.swiftlint\.yml|\.swift-format|lint\.sh)$/.test(f);
}

/** Run the Swift checks in `root`. Returns '' when clean, else what failed. Null where they are not set up. */
export function checkSwift(root) {
  // ios/lint.sh fetches SwiftLint on its first run. A hook never reaches for the network: it waits for that run.
  const shared = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: root });
  const tools = path.join(String(shared).trim(), 'fv-tools');
  if (!existsSync(tools) || !readdirSync(tools).some(name => name.startsWith('swiftlint-'))) return null;
  const run = spawnSync('bash', ['ios/lint.sh'], { cwd: root, encoding: 'utf8' });
  if (run.error || run.status === 0) return '';
  return trimmed((run.stdout || '') + (run.stderr || ''));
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

/** The first check that `files` start and that fails: what it is called and what it found. Null when all is well. */
function failing(files, { root, fallbackRoot = null, run = check, runNew = checkNew, runSwift = checkSwift }) {
  const checks = [
    [watchedNew, () => runNew(root), "The rebuild's code rules failed (npm run check:new)"],
    [watched, () => run(root, fallbackRoot), 'The type check failed (npm run typecheck and npm run typecheck:ratchet)'],
    [watchedSwift, () => runSwift(root), 'The Swift checks failed (bash ios/lint.sh; add --fix to format the files)'],
  ];
  for (const [starts, runIt, what] of checks) {
    const problems = files.some(starts) && runIt();
    if (problems) return { what, problems };
  }
  return null;
}

/** After an edit: the message for the session, or '' when there is nothing to say. */
export function afterEdit(input, { root, ...rest } = {}) {
  const file = input && input.tool_input && (input.tool_input.file_path || input.tool_input.notebook_path);
  if (!file || !root) return '';
  const rel = path.relative(root, path.resolve(file)).split(path.sep).join('/');
  if (rel.startsWith('..')) return '';
  const found = failing([rel], { root, ...rest });
  if (!found) return '';
  return `${found.what} after editing ${rel}.\nFix these before moving on; the check runs again after your next edit.\n\n${found.problems}`;
}

/** After a shell command left `changed` as they are: the message for the session, or '' with nothing to say. */
export function afterShell(changed, options = {}) {
  if (!options.root) return '';
  const found = failing(changed, options);
  if (!found) return '';
  return `${found.what} after that command.\nFix these before moving on.\n\n${found.problems}`;
}

/** Before a commit: the message that stops it, or '' to let it through. */
export function beforeCommit(staged, options = {}) {
  if (!options.root) return '';
  const found = failing(staged, options);
  return found ? `Commit stopped. ${found.what}.\nFix what is below and commit again.\n\n${found.problems}` : '';
}

/** The watched files a shell command may have changed, and a stamp that is the same while they stay as they are. */
export function leftChanged(root) {
  const lines = execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], {
    cwd: root,
    encoding: 'utf8',
  });
  const files = lines
    .split('\n')
    .filter(line => line && line[1] !== 'D' && line[0] !== 'D')
    .map(line => line.slice(3).split(' -> ').pop())
    .filter(file => watched(file) || watchedNew(file) || watchedSwift(file));
  const hash = createHash('sha1');
  for (const file of files)
    hash.update(`${file}:${statSync(path.join(root, file), { throwIfNoEntry: false })?.mtimeMs}\n`);
  return { files, stamp: hash.digest('hex') };
}

/** The folder a shell command worked in: where its last `cd` went. Sessions side by side share one `cwd`, so each names
 * its own worktree in the command. */
export function folderOf(command, cwd) {
  const moves = [...String(command || '').matchAll(/(?:^|[;&|(\n])\s*cd\s+(?:"([^"]+)"|'([^']+)'|([^\s;&|)]+))/g)];
  const folder = moves.reduce((at, [, double, single, bare]) => path.resolve(at, double ?? single ?? bare), cwd);
  return existsSync(folder) ? folder : cwd;
}

/** After a shell command: check what it left changed, unless that state was checked already. */
function shellHook() {
  const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
  const root = repoRoot(path.join(folderOf(input.tool_input?.command, input.cwd || process.cwd()), 'x'));
  if (!root) return;
  const { files, stamp } = leftChanged(root);
  const gitDir = execFileSync('git', ['rev-parse', '--absolute-git-dir'], { cwd: root, encoding: 'utf8' }).trim();
  const kept = path.join(gitDir, 'fv-checked');
  if (!files.length || (existsSync(kept) && readFileSync(kept, 'utf8') === stamp)) return;
  writeFileSync(kept, stamp);
  const message = afterShell(files, { root, fallbackRoot: process.env.CLAUDE_PROJECT_DIR });
  if (message) {
    process.stderr.write(message + '\n');
    process.exit(2);
  }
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
  if (process.argv.includes('--after-shell')) return shellHook();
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
