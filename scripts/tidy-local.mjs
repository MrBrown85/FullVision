// scripts/tidy-local.mjs: tidy a developer's own clone. Removes worktrees and
// local branches whose work is already on origin/main. Dry run by default.
//
//   node scripts/tidy-local.mjs            print what it would remove
//   node scripts/tidy-local.mjs --apply    remove it
//
// A worktree goes only when ALL hold: merged (its branch or HEAD is in
// origin/main, or a merged PR's head commit matches or contains its tip), clean
// status, not locked, no process inside it, HEAD reflog older than 2 hours, and
// no open PR on its branch. The main worktree is never touched, nor is a
// worktree under .claude/worktrees/ whose name does not start with agent-
// (the Claude desktop app cleans those up). Local branches follow the same
// merged test, must not be checked out, and are listed in
// .git/deleted-branches-<date>.txt (sha name) before deletion so they can be restored.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const MIN_AGE_MS = 2 * 60 * 60 * 1000;

// Pure: `git worktree list --porcelain` -> [{ path, head, branch, detached, locked, bare }].
export function parseWorktrees(text) {
  return text
    .split(/\n\s*\n/)
    .map(b => b.trim())
    .filter(Boolean)
    .map(block => {
      const w = { path: '', head: '', branch: null, detached: false, locked: false, bare: false };
      for (const line of block.split('\n')) {
        const [key, ...rest] = line.split(' ');
        const val = rest.join(' ');
        if (key === 'worktree') w.path = val;
        else if (key === 'HEAD') w.head = val;
        else if (key === 'branch') w.branch = val.replace(/^refs\/heads\//, '');
        else if (key === 'detached') w.detached = true;
        else if (key === 'locked') w.locked = true;
        else if (key === 'bare') w.bare = true;
      }
      return w;
    });
}

// Pure: why this worktree may never be touched, or null.
export function protectedReason(wtPath, mainPath) {
  if (path.resolve(wtPath) === path.resolve(mainPath)) return 'main worktree';
  const m = /[/\\]\.claude[/\\]worktrees[/\\]([^/\\]+)$/.exec(wtPath);
  if (m && !m[1].startsWith('agent-')) return 'belongs to a Claude desktop session';
  return null;
}

// Pure: the keep/remove decision for one worktree.
// facts: { protectedReason, merged, clean, locked, inUse, reflogAgeMs, openPr }
// Returns null to remove, or the reason to keep.
export function keepReason(f) {
  if (f.protectedReason) return f.protectedReason;
  if (f.locked) return 'locked';
  if (!f.merged) return 'not merged';
  if (f.openPr) return 'open PR';
  if (!f.clean) return 'uncommitted changes';
  if (f.inUse) return 'a process is running in it';
  if (!(f.reflogAgeMs >= MIN_AGE_MS)) return 'used in the last 2 hours';
  return null;
}

// Pure: the keep/delete decision for one local branch.
// facts: { name, checkedOut, merged, openPr }
export function branchKeepReason(f) {
  if (f.name === 'main' || f.name === 'production') return 'protected branch';
  if (f.checkedOut) return 'checked out';
  if (f.openPr) return 'open PR';
  if (!f.merged) return 'not merged';
  return null;
}

// Pure: a merged PR covers a tip if its head commit is the tip or contains it,
// that is, the tip is in the set of commits reachable from the merged PR heads.
export function coveredByPr(tip, reachable) {
  return reachable.has(tip);
}

const PIPES = { encoding: 'utf8', maxBuffer: 1 << 29, stdio: ['ignore', 'pipe', 'pipe'] };

function git(args) {
  return execFileSync('git', args, PIPES);
}
function tryGit(args) {
  try {
    return git(args);
  } catch {
    return null;
  }
}

function duKb(p) {
  try {
    return Number(execFileSync('du', ['-sk', p], PIPES).split(/\s/)[0]) || 0;
  } catch {
    return 0;
  }
}
const gb = kb => (kb / 1024 / 1024).toFixed(2) + ' GB';

function ghJson(args) {
  try {
    return JSON.parse(execFileSync('gh', args, PIPES));
  } catch {
    return null;
  }
}

function busyPaths() {
  let out = '';
  try {
    out = execFileSync('lsof', ['-a', '-d', 'cwd', '-F', 'n'], PIPES);
  } catch (e) {
    // lsof exits non-zero when some processes are unreadable; keep what it printed.
    out = String(e.stdout || '');
  }
  return out
    .split('\n')
    .filter(l => l.startsWith('n'))
    .map(l => l.slice(1));
}

function reflogAgeMs(wtPath, now) {
  const out = tryGit(['-C', wtPath, 'reflog', 'show', '--date=unix', '--format=%gd', '-n', '1', 'HEAD']);
  const m = out && /\{(\d+)\}/.exec(out);
  return m ? now - Number(m[1]) * 1000 : Infinity;
}

function main(argv) {
  const apply = argv.includes('--apply');
  const unknown = argv.filter(a => a !== '--apply');
  if (unknown.length) throw new Error('Unknown option ' + unknown.join(' '));
  const here = git(['rev-parse', '--show-toplevel']).trim();
  const worktrees = parseWorktrees(git(['-C', here, 'worktree', 'list', '--porcelain']));
  const mainPath = worktrees[0].path;
  const common = path.resolve(mainPath, git(['-C', mainPath, 'rev-parse', '--git-common-dir']).trim());
  const now = Date.now();

  // One rev-list per set, not one git call per branch and PR.
  const revList = refs => {
    if (!refs.length) return new Set();
    const out = execFileSync('git', ['-C', mainPath, 'rev-list', '--stdin'], {
      ...PIPES,
      input: refs.join('\n') + '\n',
    });
    return new Set(out.split('\n').filter(Boolean));
  };
  const onMain = revList(['origin/main']);

  const merged = ghJson(['pr', 'list', '--state', 'merged', '--limit', '4000', '--json', 'headRefName,headRefOid']);
  const open = ghJson(['pr', 'list', '--state', 'open', '--limit', '1000', '--json', 'headRefName']);
  if (!merged) console.log('Note: gh is missing or failed, so squash-merged branches are not recognised.');
  if (!open) console.log('Note: gh could not list open PRs, so no branch is known to have one.');
  // Heads that this clone has (squash-merged branches' heads are usually fetched).
  const heads = [...new Set((merged || []).map(p => p.headRefOid))];
  const have = heads.length
    ? execFileSync('git', ['-C', mainPath, 'cat-file', '--batch-check=%(objectname) %(objecttype)'], {
        ...PIPES,
        input: heads.join('\n') + '\n',
      })
        .split('\n')
        .filter(l => l.endsWith(' commit'))
        .map(l => l.split(' ')[0])
    : [];
  const viaPr = revList(have);
  const openBranches = new Set((open || []).map(p => p.headRefName));
  const mergedTip = tip => onMain.has(tip) || coveredByPr(tip, viaPr);

  const busy = busyPaths();
  const inUse = p => busy.some(b => b === p || b.startsWith(p + path.sep));

  const kept = new Map();
  const keep = (reason, what) => kept.set(reason, [...(kept.get(reason) || []), what]);

  const removeWt = [];
  for (const w of worktrees) {
    const prot = protectedReason(w.path, mainPath);
    if (prot) {
      keep(prot, w.path);
      continue;
    }
    if (!fs.existsSync(w.path)) {
      keep('missing on disk (prune handles it)', w.path);
      continue;
    }
    const status = tryGit(['-C', w.path, 'status', '--porcelain']);
    const reason = keepReason({
      protectedReason: null,
      locked: w.locked,
      merged: mergedTip(w.head),
      openPr: w.branch ? openBranches.has(w.branch) : false,
      clean: status !== null && status.trim() === '',
      inUse: inUse(w.path),
      reflogAgeMs: reflogAgeMs(w.path, now),
    });
    if (reason) keep(reason, w.branch || w.path);
    else removeWt.push(w);
  }

  const checkedOut = new Set(worktrees.map(w => w.branch).filter(Boolean));
  const leaving = new Set(removeWt.map(w => w.branch).filter(Boolean));
  const refs = git(['-C', mainPath, 'for-each-ref', '--format=%(objectname) %(refname:short)', 'refs/heads']);
  const removeBr = [];
  for (const line of refs.split('\n').filter(Boolean)) {
    const i = line.indexOf(' ');
    const sha = line.slice(0, i);
    const name = line.slice(i + 1);
    const reason = branchKeepReason({
      name,
      checkedOut: checkedOut.has(name) && !leaving.has(name),
      openPr: openBranches.has(name),
      merged: mergedTip(sha),
    });
    if (reason) keep(reason + ' (branch)', name);
    else removeBr.push({ sha, name });
  }

  const sizes = new Map(removeWt.map(w => [w.path, duKb(w.path)]));
  const total = [...sizes.values()].reduce((a, b) => a + b, 0);
  console.log(`${apply ? 'Removing' : 'Would remove'} ${removeWt.length} worktrees (${gb(total)}):`);
  for (const w of removeWt) console.log('  ' + w.path + '  ' + (w.branch || 'detached ' + w.head.slice(0, 8)));
  console.log(`${apply ? 'Deleting' : 'Would delete'} ${removeBr.length} local branches.`);

  let freed = 0;
  if (apply) {
    const failedBranches = new Set();
    for (const w of removeWt) {
      try {
        git(['-C', mainPath, 'worktree', 'remove', w.path]);
        freed += sizes.get(w.path);
      } catch {
        keep('git refused to remove it', w.path);
        if (w.branch) failedBranches.add(w.branch);
      }
    }
    git(['-C', mainPath, 'worktree', 'prune']);
    const todo = removeBr.filter(b => !failedBranches.has(b.name));
    const log = path.join(common, `deleted-branches-${new Date().toISOString().slice(0, 10)}.txt`);
    fs.appendFileSync(log, todo.map(b => `${b.sha} ${b.name}\n`).join(''));
    for (const b of todo) tryGit(['-C', mainPath, 'branch', '-D', b.name]);
    console.log(`Branch names and tips saved in ${log}`);
  }

  console.log('\nKept, by reason:');
  for (const [reason, items] of [...kept].sort((a, b) => b[1].length - a[1].length)) {
    console.log(`  ${items.length}  ${reason}`);
  }
  if (apply) console.log(`\nFreed ${gb(freed)}.`);
  else console.log(`\nDry run: nothing changed. Run with --apply to remove. Would free about ${gb(total)}.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
