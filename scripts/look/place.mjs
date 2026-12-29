// Where the boards read from and write to, and the words on the command line. Nothing it makes goes in the repository.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, symlinkSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export const ROOT = resolve(import.meta.dirname, '../..');
export const OUT = process.env.FV_LOOK_OUT || join(homedir(), 'FullVision-notes/look-boards-2026-12-25');

export const git = (...words) =>
  execFileSync('git', ['-C', ROOT, ...words], { encoding: 'utf8', maxBuffer: 1 << 28 }).trimEnd();
export const commitOf = name => git('rev-parse', '--verify', `${name}^{commit}`);
export const fileAt = (commit, path) => git('show', `${commit}:${path}`);

/** The lines of a commit that match, as { file, line, text }. */
export function linesAt(commit, pattern, ...paths) {
  let found = '';
  try {
    found = git('grep', '-nE', pattern, commit, '--', ...paths);
  } catch {
    // None match.
  }
  return found
    .split('\n')
    .filter(Boolean)
    .map(each => /^[^:]+:([^:]+):(\d+):(.*)$/.exec(each))
    .map(([, file, line, text]) => ({ file, line: Number(line), text: text.trim() }));
}

/** `--mac claude/x --only a,b` as { mac: 'claude/x', only: 'a,b' }. */
export function asked(words) {
  const said = {};
  for (let at = 0; at < words.length; at += 2) {
    if (!words[at].startsWith('--') || words[at + 1] === undefined)
      throw new Error(`Not understood: ${words.slice(at).join(' ')}`);
    said[words[at].slice(2)] = words[at + 1];
  }
  return said;
}

/** Whether a page or part is among those asked for: `new-assessment` is every state of it. */
export function isAsked(only, id) {
  return !only || only.split(',').some(each => id === each || id.startsWith(`${each}--`));
}

/** A folder with that commit's files, made once and kept, so the next run builds nothing. */
export function treeOf(commit) {
  const tree = join(realpathSync(tmpdir()), 'fullvision-look', commit.slice(0, 9));
  if (existsSync(join(tree, 'package.json'))) return tree;
  mkdirSync(resolve(tree, '..'), { recursive: true });
  git('worktree', 'prune');
  git('worktree', 'add', '--detach', '--force', tree, commit);
  symlinkSync(realpathSync(join(ROOT, 'node_modules')), join(tree, 'node_modules'));
  return tree;
}

export const macFolder = branch => join(OUT, 'mac', branch.replace(/^(origin\/)?claude\//, '').replaceAll('/', '-'));

export const readJson = file => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null);
export const namesIn = (folder, end) =>
  existsSync(folder) ? readdirSync(folder).filter(each => each.endsWith(end)) : [];
