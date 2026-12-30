/**
 * Which browser tests GitHub's machines run (.github/workflows/ci.yml). On a pull request the new app's tests run on the live data
 * layer alone, those that wait for it (e2e/waiting.js) on the old layer, and so does everything else. A test that fell
 * between the two would run nowhere, and nobody would see it.
 */
import { execFile, spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { beforeAll, describe, expect, it } from 'vitest';
import { deal } from '../scripts/e2e-shard.mjs';

const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');
/** One job's own lines. */
const jobOf = name => workflow.split(new RegExp(`^  ${name}:$`, 'm'))[1].split(/^  [\w-]+:$/m)[0];
/** What a line of a job says for this kind of run: `${{ github.event_name == 'pull_request' && 'this' || 'that' }}`, or itself. */
function said(job, name, event) {
  const [, text] = new RegExp(`^ +${name}: (.+)$`, 'm').exec(jobOf(job)) ?? [];
  const [, isFor, onPull, otherwise] =
    /^\$\{\{ (?:fromJSON\()?github\.event_name == '(\w+)' && '(.*?)' \|\| '(.*?)'\)? \}\}$/.exec(text ?? '') ?? [];
  return isFor ? (event === isFor ? onPull : otherwise) : text;
}

const run = promisify(execFile);
/** Every test a machine would choose from, as "file:line › title". */
async function listed(env) {
  const { stdout } = await run('npx', ['playwright', 'test', '--list', '--reporter=list'], {
    env: { ...process.env, FV_LAYER: '', FV_WAITING: '', FV_FLAKY: '', FV_NOT_LIVE: '', ...env },
    maxBuffer: 1 << 26,
  }).catch(error => (/^Total: 0 tests/m.test(error.stdout) ? error : Promise.reject(error)));
  const tests = [...stdout.matchAll(/^ {2}\[chromium\] › (\S+?:\d+):\d+ › (.+)$/gm)].map(([, at, title]) => ({
    at,
    name: `${at} › ${title}`,
  }));
  expect(tests.length).toBe(Number(/^Total: (\d+) tests?/m.exec(stdout)?.[1]));
  return tests;
}
const names = tests => tests.map(({ name }) => name).toSorted();

const JOBS = ['e2e', 'e2e-live'];
/** On a job's machines, by kind of run: each machine's tests. */
async function machines(job, event) {
  const tests = await listed({
    FV_LAYER: said(job, 'FV_LAYER', event) ?? '',
    FV_NOT_LIVE: said(job, 'FV_NOT_LIVE', event) ?? '',
  });
  const count = JSON.parse(said(job, 'shard', event)).length;
  const times = JSON.parse(readFileSync('scripts/e2e-shard-times.json', 'utf8'));
  const dealt = deal(
    tests.map(({ at }) => at),
    count,
    times,
  );
  return dealt.map(places => tests.filter(({ at }) => places.includes(at)));
}

describe('on a pull request', () => {
  let every, waiting, old, live, flaky;
  beforeAll(async () => {
    const [today, setAside, onLive, waits, ...byJob] = await Promise.all([
      listed({}),
      listed({ FV_FLAKY: '1' }),
      listed({ FV_LAYER: 'new' }),
      listed({ FV_LAYER: 'new', FV_WAITING: '1' }),
      ...JOBS.map(job => machines(job, 'pull_request')),
    ]);
    every = [...new Set(names([...today, ...setAside, ...onLive, ...waits]))];
    waiting = names(waits);
    flaky = names(setAside);
    [old, live] = byJob;
  }, 240_000);

  it('every test runs on one machine, and none on two', () => {
    expect(names([...old, ...live].flat())).toEqual(every.filter(name => !flaky.includes(name)));
    for (const machine of [...old, ...live]) expect(machine.length).toBeGreaterThan(0);
  });

  it('every file of tests has some', () => {
    const files = new Set(every.map(name => name.split(':')[0]));
    expect(readdirSync('e2e').filter(file => file.endsWith('.spec.js') && !files.has(file))).toEqual([]);
  });

  it('those that wait for the live layer run on the old one', () => {
    expect(names(old.flat())).toEqual(expect.arrayContaining(waiting));
  });
});

it('after a merge the old layer runs every test, and the live one all but those that wait', async () => {
  const [[old, live], today, onLive] = await Promise.all([
    Promise.all(JOBS.map(job => machines(job, 'push'))),
    listed({}),
    listed({ FV_LAYER: 'new' }),
  ]);
  expect(names(old.flat())).toEqual(names(today));
  expect(names(live.flat())).toEqual(names(onLive));
}, 240_000);

describe('browser-tests, the check a pull request needs', () => {
  const job = jobOf('browser-tests');
  const GREEN = {
    'changes.result': 'success',
    'changes.outputs.browser': 'true',
    'changes.outputs.webkit': 'false',
    'e2e.result': 'success',
    'e2e-live.result': 'success',
    'e2e-webkit.result': 'skipped',
  };
  const passes = differs => {
    const script = job
      .split(/^ +run: \|\n/m)[1]
      .replaceAll(/\$\{\{ needs\.([\w.-]+) \}\}/g, (_, name) => ({ ...GREEN, ...differs })[name] ?? 'not known');
    return spawnSync('bash', ['-e', '-c', script]).status === 0;
  };

  it('waits for every machine', () => {
    for (const each of [...JOBS, 'e2e-webkit']) {
      expect(/^ +needs: \[(.+)\]$/m.exec(job)?.[1].split(', ')).toContain(each);
      expect(jobOf(each)).toContain('needs: changes\n');
    }
  });

  it.each([
    ['all passed', {}, true],
    ['one on the old layer failed', { 'e2e.result': 'failure' }, false],
    ['one on the live layer failed', { 'e2e-live.result': 'failure' }, false],
    ['the live layer’s were cut off', { 'e2e-live.result': 'cancelled' }, false],
    ['the live layer’s never ran', { 'e2e-live.result': 'skipped' }, false],
    ['the old layer’s never ran', { 'e2e.result': 'skipped' }, false],
    [
      'nothing a browser test reaches changed',
      { 'changes.outputs.browser': 'false', 'e2e.result': 'skipped', 'e2e-live.result': 'skipped' },
      true,
    ],
    ['after a merge, all passed', { 'changes.outputs.webkit': 'true', 'e2e-webkit.result': 'success' }, true],
    ['after a merge, Safari’s failed', { 'changes.outputs.webkit': 'true', 'e2e-webkit.result': 'failure' }, false],
    [
      'after a merge, one on the live layer failed',
      { 'changes.outputs.webkit': 'true', 'e2e-webkit.result': 'success', 'e2e-live.result': 'failure' },
      false,
    ],
  ])('%s', (_, differs, isGreen) => expect(passes(differs)).toBe(isGreen));
});
