// Every unit test runs on the live data layer, with door/ in the place of data-api/ as the live builds have it
// (scripts/new-door.mjs), but for those in tests/on-the-old-layer.json. That list only gets shorter.
//
//   node scripts/old-layer-tests.mjs                     how many are on it
//   node scripts/old-layer-tests.mjs --try tests/x.test.js   runs these on the live layer and takes off each that passes
//   node scripts/old-layer-tests.mjs HEAD^1              fails when it names a test it didn't at that commit (ci.yml)
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { newDoor } from './new-door.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const LIST = 'tests/on-the-old-layer.json';

/** @returns {string[]} */
export const readList = () => JSON.parse(readFileSync(resolve(ROOT, LIST), 'utf8'));

/** vitest's two groups of the tests in `include`. A file named in FV_LIVE_TRY runs on the live layer whatever the list says.
    @param {string[]} include */
export function testGroups(include) {
  const tried = process.env.FV_LIVE_TRY?.split(',') ?? [];
  const old = readList().filter(file => !tried.includes(file));
  // newDoor asks this of the process vitest starts in. Each group's `env` is what its tests see.
  process.env.FV_LAYER = 'new';
  return [
    {
      extends: true,
      plugins: [newDoor],
      test: { name: 'live', include, exclude: old, env: { FV_LAYER: 'new' } },
    },
    // An empty `include` would mean vitest's own, every test there is.
    ...(old.length ? [{ extends: true, test: { name: 'old layer', include: old, env: { FV_LAYER: '' } } }] : []),
  ];
}

/** @param {string[]} before @param {string[]} now */
export const added = (before, now) => now.filter(file => !before.includes(file));

/** @param {string} commit @returns {string[] | null} */
function listAt(commit) {
  const git = (/** @type {string[]} */ ...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  return git('ls-tree', '--name-only', commit, LIST).trim() ? JSON.parse(git('show', `${commit}:${LIST}`)) : null;
}

/** @param {string} file */
function passesLive(file) {
  const env = { ...process.env, FV_LIVE_TRY: file };
  try {
    execFileSync('npx', ['vitest', 'run', file, '--project=live'], { cwd: ROOT, env, stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

if (import.meta.main) {
  const [asked, ...files] = process.argv.slice(2);
  const list = readList();
  if (asked === '--try') {
    const passed = files.filter(file => list.includes(file) && passesLive(file));
    const left = list.filter(file => !passed.includes(file));
    writeFileSync(resolve(ROOT, LIST), `${JSON.stringify(left, null, 2)}\n`);
    console.log(`Off the list: ${passed.length} of ${files.length}.\n${passed.join('\n')}`);
  } else {
    const before = asked ? listAt(asked) : null;
    console.log(`Unit tests on the old data layer: ${list.length}${before ? `, from ${before.length}` : ''}`);
    const more = before ? added(before, list) : [];
    if (more.length) {
      console.error(
        `These were not on the list, and it only gets shorter. Put the test or the app right:\n${more.join('\n')}`,
      );
      process.exit(1);
    }
  }
}
