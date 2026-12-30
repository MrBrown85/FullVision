// The list of browser tests that wait for the live data layer (e2e/waiting.js) only gets shorter. Fails when it names a test
// that the commit given doesn't: node scripts/waiting-shrinks.mjs HEAD^1
import { execFileSync } from 'node:child_process';
import { WAITING } from '../e2e/waiting.js';

/** @param {Record<string, object>} list */
const names = list => Object.entries(list).flatMap(([file, titles]) => Object.keys(titles).map(t => `${file} › ${t}`));

const commit = process.argv[2] ?? 'HEAD^1';
const git = (/** @type {string[]} */ ...args) => execFileSync('git', args, { encoding: 'utf8' });
const isNew = !git('ls-tree', '--name-only', commit, 'e2e/waiting.js').trim();
const code = isNew ? '' : git('show', `${commit}:e2e/waiting.js`);
const before = isNew ? null : names((await import(`data:text/javascript,${encodeURIComponent(code)}`)).WAITING);
const now = names(WAITING);
const added = before ? now.filter(name => !before.includes(name)) : [];

console.log(`Waiting for the live data layer: ${now.length}${before ? `, from ${before.length}` : ', the first list'}`);
if (added.length) {
  console.error(
    `These were not on the list, and it only gets shorter. Put the test or the app right:\n${added.join('\n')}`,
  );
  process.exit(1);
}
