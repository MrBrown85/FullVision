// scripts/prove/fault.mjs: plants a fault in one source file and puts the file back (scripts/prove.mjs).
//
// Before the file is touched, a journal goes to disk with the file as it was. It stays until the file is back, so a
// run that was killed outright leaves enough for `node scripts/prove.mjs --restore`. It lives in this worktree's own
// git folder, where no commit can pick it up.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { textHash } from '../mutate/store.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** A reason not to go on, in words for the person at the keyboard. */
export class Refused extends Error {}

export const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
export const hashOf = file => textHash(fs.readFileSync(path.join(ROOT, file)));

/** A path inside the repository, as git writes it. */
export function inRepo(file) {
  const inside = path.relative(ROOT, path.resolve(ROOT, file));
  if (inside.startsWith('..') || !fs.existsSync(path.join(ROOT, inside)))
    throw new Refused(`There is no file ${file} in this repository.`);
  return inside;
}

/** When a process started, so a number used again by another is not taken for it; '' when it is gone. */
function startOf(pid) {
  try {
    return execFileSync('ps', ['-o', 'lstart=', '-p', String(pid)], { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}
const mark = pid => ({ pid, started: startOf(pid) });
const alive = it => !!it?.started && startOf(it.pid) === it.started;

const journalPath = () => path.resolve(ROOT, git('rev-parse', '--git-path', 'prove-journal.json'));
function readJournal() {
  const file = journalPath();
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
}
function writeJournal(journal) {
  const file = journalPath();
  fs.writeFileSync(file + '.new', JSON.stringify(journal));
  fs.renameSync(file + '.new', file);
}

/** Stop a test run and all it started, by its own process group: asked first, then made to. */
export async function stopGroup(pid) {
  const send = signal => {
    try {
      process.kill(-pid, signal);
      return true;
    } catch {
      return false; // already gone
    }
  };
  send('SIGINT');
  for (let i = 0; i < 100 && send(0); i++) await new Promise(r => setTimeout(r, 100));
  send('SIGKILL');
}

/** Refuses while an earlier run's fault may still be in a file. */
export function refuseIfUnfinished() {
  const journal = readJournal();
  if (!journal) return;
  if (alive(journal.owner)) throw new Refused('Another proof is running in this worktree. Wait for it to end.');
  throw new Refused(
    `An earlier run was stopped with a fault still in ${journal.file}. Run: node scripts/prove.mjs --restore`,
  );
}

const countOf = (text, find) => text.split(find).length - 1;
/** The line the text is first found on, or 0 when it is not there `times` times. */
export function lineOf(file, { find, times = 1 }) {
  const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
  return countOf(text, find) === times ? text.slice(0, text.indexOf(find)).split('\n').length : 0;
}

/** Refuses a fault that cannot be planted, or a file whose "as it was" is not clear. */
export function checkFault(file, { find, replace, times = 1 }) {
  if (!find) throw new Refused('--find is empty.');
  if (find === replace) throw new Refused('--find and --replace are the same: that is no fault.');
  if (!git('ls-files', '--', file)) throw new Refused(`${file} is not in git, so there is nothing to put it back to.`);
  if (git('status', '--porcelain', '--', file))
    throw new Refused(`${file} has changes that are not committed. Commit them first.`);
  const found = countOf(fs.readFileSync(path.join(ROOT, file), 'utf8'), find);
  if (found !== times)
    throw new Refused(`The text to find is in ${file} ${found} times, not ${times}. Give more of it, or --times.`);
}

/** Puts the fault in, the journal first. */
export function plant(file, { find, replace }, { builds = false } = {}) {
  const full = path.join(ROOT, file);
  const before = fs.readFileSync(full);
  const faulted = before.toString('utf8').split(find).join(replace);
  writeJournal({
    file,
    builds,
    owner: mark(process.pid),
    original: before.toString('base64'),
    hash: textHash(before),
    faultedHash: textHash(faulted),
  });
  fs.writeFileSync(full, faulted);
  if (hashOf(file) !== textHash(faulted) || textHash(faulted) === textHash(before))
    throw new Error(`The fault did not reach ${file}.`);
}

/** Notes the test run's process, so --restore can stop one its owner left behind. */
export function noteRun(pid) {
  const journal = readJournal();
  if (journal) writeJournal({ ...journal, run: mark(pid) });
}

/** Puts the file back byte for byte and checks it. Does nothing when no fault is in. */
export function putBack() {
  const journal = readJournal();
  if (!journal) return null;
  const full = path.join(ROOT, journal.file);
  const now = fs.existsSync(full) ? hashOf(journal.file) : '';
  // Someone else's edit is never written over.
  if (now !== journal.hash && now !== journal.faultedHash)
    throw new Refused(
      `${journal.file} was changed by something else while the fault was in it, so it was left alone. ` +
        `Keep what you need, run "git checkout -- ${journal.file}", then node scripts/prove.mjs --restore`,
    );
  if (now !== journal.hash) fs.writeFileSync(full, Buffer.from(journal.original, 'base64'));
  if (hashOf(journal.file) !== journal.hash) throw new Error(`${journal.file} could not be put back.`);
  // A browser run built the app with the fault in it: a copy nobody should open.
  if (journal.builds)
    for (const dir of ['dist', 'dist-app']) fs.rmSync(path.join(ROOT, dir), { recursive: true, force: true });
  fs.rmSync(journalPath());
  return journal.file;
}

/** --restore: after a run that was killed outright. */
export async function restore() {
  const journal = readJournal();
  if (!journal) return null;
  if (alive(journal.owner)) throw new Refused('That proof is still running: it puts the file back itself.');
  if (alive(journal.run)) await stopGroup(journal.run.pid);
  return putBack();
}
