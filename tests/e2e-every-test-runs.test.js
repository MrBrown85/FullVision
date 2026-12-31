/**
 * Which browser tests GitHub's machines run (.github/workflows/ci.yml). A test no machine
 * was given would run nowhere, and nobody would see it.
 */
import { execFile, spawnSync } from 'node:child_process';
import {
  chmodSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SKIPPED } from '../e2e/skipped.js';

const SKIPS = './scripts/skipped-tests.mjs';
const run = promisify(execFile);
const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');
/** One job's own lines. */
const jobOf = name => workflow.split(new RegExp(`^  ${name}:$`, 'm'))[1].split(/^  [\w-]+:$/m)[0];
/** The commands of a job's step. */
const commandsOf = (job, step) =>
  jobOf(job)
    .split(`- name: ${step}\n`)[1]
    .split(/^ +- name: /m)[0]
    .split(/^ +run: (?:\|\n)?/m)[1];

const folder = realpathSync(mkdtempSync(path.join(tmpdir(), 'fv-machines-')));
afterAll(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));

let turn = Promise.resolve();
/** Each after the one before, to leave the computer room for other work. */
const inTurn = work => (turn = turn.then(work));

const lists = new Map();
/** What `playwright test --list` says with these settings. In turn, and in a store of their own: when two at once fill the place
    Playwright keeps compiled files, it gives wrong line numbers. */
function listing(env) {
  const key = JSON.stringify(env);
  if (!lists.has(key))
    lists.set(
      key,
      inTurn(() => list(env)),
    );
  return lists.get(key);
}
async function list(env) {
  const { stdout } = await run('npx', ['playwright', 'test', '--list', '--reporter=list'], {
    env: {
      ...process.env,
      ...{ FV_FLAKY: '', PWTEST_CACHE_DIR: path.join(folder, 'compiled'), ...env },
    },
    maxBuffer: 1 << 26,
  }).catch(error => (/^Total: 0 tests/m.test(error.stdout) ? error : Promise.reject(error)));
  return stdout;
}
/** Each test of a list: where it is, and that with its title. */
function testsIn(text) {
  const tests = [...text.matchAll(/^ {2}\[chromium\] › (\S+?:\d+):\d+ › (.+)$/gm)].map(([, at, title]) => ({
    at: `e2e/${at}`,
    name: `${at} › ${title}`,
  }));
  expect(tests.length).toBe(Number(/^Total: (\d+) tests?/m.exec(text)?.[1]));
  return tests;
}
const listed = async env => testsIn(await listing(env));
const names = tests => tests.map(({ name }) => name).toSorted();

/** Stands in for npx: writes down what it was asked for, and gives the list, or the number at the places named. */
const NPX = `#!/usr/bin/env node
const { appendFileSync, readFileSync } = require('node:fs');
const asked = process.argv.slice(2);
appendFileSync('asked.txt', JSON.stringify(asked) + '\\n');
const list = readFileSync(process.env.LIST, 'utf8');
if (asked.slice(0, 4).join(' ') !== 'playwright test --list --reporter=list') process.exit(0);
const places = new Set(asked.slice(4));
if (!places.size) process.stdout.write(list);
else {
  const at = [...list.matchAll(/^  \\[chromium\\] › (\\S+?:\\d+):/gm)].filter(([, place]) => places.has('e2e/' + place));
  console.log('Total: ' + at.length + ' tests in some files');
}
`;
/** The tests on each machine: the job's own steps say which places it runs. */
async function machines() {
  const text = await listing({});
  const tests = testsIn(text);
  const numbers = JSON.parse(/^ +shard: (.+)$/m.exec(jobOf('e2e'))[1]);
  expect(numbers).toEqual(numbers.map((_, at) => at + 1));
  const here = path.join(folder, 'machines');
  mkdirSync(here);
  writeFileSync(path.join(here, 'list.txt'), text);
  writeFileSync(path.join(here, 'npx'), NPX);
  chmodSync(path.join(here, 'npx'), 0o755);
  return Promise.all(
    numbers.map(async number => {
      const machine = path.join(here, String(number));
      for (const file of ['e2e-shard.mjs', 'e2e-shard-times.json'])
        cpSync(`scripts/${file}`, path.join(machine, 'scripts', file));
      const script = [commandsOf('e2e', "Pick this shard's tests"), commandsOf('e2e', 'Run Playwright')]
        .join('\n')
        .replaceAll('${{ matrix.shard }}', number)
        .replaceAll('${{ strategy.job-total }}', numbers.length);
      const env = { ...process.env, PATH: `${here}:${process.env.PATH}`, LIST: path.join(here, 'list.txt') };
      await inTurn(() => run('bash', ['-e', '-c', script], { cwd: machine, env }));
      const asked = readFileSync(path.join(machine, 'asked.txt'), 'utf8').trim().split('\n').map(JSON.parse);
      const [first, , last] = asked;
      expect(asked).toHaveLength(3);
      expect(first).toEqual(['playwright', 'test', '--list', '--reporter=list']);
      expect(last.slice(0, 3)).toEqual(['playwright', 'test', `--reporter=list,blob,${SKIPS}`]);
      const places = last.slice(3);
      expect(places.filter(place => !tests.some(({ at }) => at === place))).toEqual([]);
      return tests.filter(({ at }) => places.includes(at));
    }),
  );
}

describe('the machines', () => {
  let every, byMachine;
  beforeAll(async () => {
    [every, byMachine] = await Promise.all([listed({}), machines()]);
  }, 240_000);

  it('run every test once, but those set aside as flaky', () => {
    expect(names(byMachine.flat())).toEqual(names(every));
    for (const machine of byMachine) expect(machine.length).toBeGreaterThan(0);
  });

  it('every file of tests has some', async () => {
    const all = [...every, ...(await listed({ FV_FLAKY: '1' }))];
    const files = new Set(all.map(({ name }) => name.split(':')[0]));
    expect(readdirSync('e2e').filter(file => file.endsWith('.spec.js') && !files.has(file))).toEqual([]);
  });
});

describe('a test that skips itself as it runs', () => {
  /** A machine's run of one file of tests, none of which opens a browser. */
  function runOf(file, tests) {
    const here = path.join(folder, `skips-${file}`);
    mkdirSync(here);
    symlinkSync(path.resolve('node_modules'), path.join(here, 'node_modules'));
    writeFileSync(path.join(here, file), `import { test } from '@playwright/test';\n${tests}`);
    writeFileSync(path.join(here, 'playwright.config.mjs'), 'export default { retries: 1 };');
    const args = ['playwright', 'test', `--reporter=list,${path.resolve(SKIPS)}`];
    const { status, stdout } = spawnSync('npx', args, { cwd: here, encoding: 'utf8' });
    return { isGreen: status === 0, said: stdout };
  }
  const PASSES = "test('runs', () => {});";

  it('fails its machine when nothing says why', () => {
    const { isGreen, said } = runOf(
      'a.spec.js',
      `${PASSES} test.describe('b', () => test('c', () => test.skip(true)));`,
    );
    expect(said).toContain('nothing ran it: a.spec.js › b › c');
    expect(isGreen).toBe(false);
  });

  it('fails it on a retry too', () => {
    const fails = "test('c', ({}, { retry }) => { test.skip(retry > 0); throw new Error(); });";
    expect(runOf('d.spec.js', `${PASSES} ${fails}`).isGreen).toBe(false);
  });

  it('is let by when e2e/skipped.js does, by its title or its group', () => {
    const tests = `${PASSES} test.describe('full-size pages (STICKER_COMPARE=all)', () => test.fixme('c', () => {}));`;
    expect(runOf('scan-label-worker.spec.js', tests).isGreen).toBe(true);
    expect(runOf('audio-squeeze-numbers.spec.js', `${PASSES} test('numbers', () => test.skip());`).isGreen).toBe(true);
  });

  it('is there, when e2e/skipped.js names it', async () => {
    const all = (await listed({})).map(({ name }) => name.replace(/:\d+ › /, ' › '));
    for (const [file, titles] of Object.entries(SKIPPED))
      for (const title of Object.keys(titles)) {
        const named = `${file} › ${title}`;
        expect(
          all.some(name => name === named || name.startsWith(`${named} › `)),
          named,
        ).toBe(true);
      }
  }, 240_000);
});

describe('browser-tests, the check a pull request needs', () => {
  const job = jobOf('browser-tests');
  const GREEN = {
    'changes.result': 'success',
    'changes.outputs.browser': 'true',
    'changes.outputs.webkit': 'false',
    'e2e.result': 'success',
    'e2e-webkit.result': 'skipped',
  };
  const passes = differs => {
    const script = job
      .split(/^ +run: \|\n/m)[1]
      .replaceAll(/\$\{\{ needs\.([\w.-]+) \}\}/g, (_, name) => ({ ...GREEN, ...differs })[name] ?? 'not known');
    return spawnSync('bash', ['-e', '-c', script]).status === 0;
  };

  it('waits for every machine', () => {
    for (const each of ['e2e', 'e2e-webkit']) {
      expect(/^ +needs: \[(.+)\]$/m.exec(job)?.[1].split(', ')).toContain(each);
      expect(jobOf(each)).toContain('needs: changes\n');
      expect(jobOf(each)).not.toContain('continue-on-error');
    }
  });

  it.each([
    ['all passed', {}, true],
    ['one failed', { 'e2e.result': 'failure' }, false],
    ['they were cut off', { 'e2e.result': 'cancelled' }, false],
    ['they never ran', { 'e2e.result': 'skipped' }, false],
    ['nothing a browser test reaches changed', { 'changes.outputs.browser': 'false', 'e2e.result': 'skipped' }, true],
    ['after a merge, all passed', { 'changes.outputs.webkit': 'true', 'e2e-webkit.result': 'success' }, true],
    ['after a merge, Safari’s failed', { 'changes.outputs.webkit': 'true', 'e2e-webkit.result': 'failure' }, false],
    [
      'after a merge, one in Chrome failed',
      { 'changes.outputs.webkit': 'true', 'e2e-webkit.result': 'success', 'e2e.result': 'failure' },
      false,
    ],
  ])('%s', (_, differs, isGreen) => expect(passes(differs)).toBe(isGreen));
});
