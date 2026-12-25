// scripts/prove/runners.mjs: runs one test and says what became of it (scripts/prove.mjs).
//
// Each runner answers the same way: { tests, broke, hung }. A test is { name, title, state, failure }, its failure
// { kind, says, failedOn }, where `kind` is 'assertion' (an expect that did not hold), 'timeout' or 'crash', and
// `failedOn` is 'missing element' for the weaker kind of assertion a browser test can fail on. `broke` is why the
// run had no tests to report. `hung` is a run stopped at its time limit.
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { stripVTControlCharacters } from 'node:util';
import { ROOT, Refused, noteRun, stopGroup } from './fault.mjs';

/** The test run going now, for a Ctrl-C to stop. */
let running = null;
export const stopRunning = () => running && stopGroup(running);

/** A failure's words as they may be kept in a public repository: no colours, no path on this machine. */
const publicWords = text =>
  stripVTControlCharacters(String(text))
    .replaceAll(ROOT + '/', '')
    .replace(/(?:file:\/\/)?\/(?:Users|home|private|tmp|var)\/[^\s'"`)]+/g, '<path>');
const firstLine = text => text.split('\n').find(line => line.trim()) ?? '';
const short = text => publicWords(text).trim().slice(0, 300);

/** What a run printed, from its first error on. */
function firstError(output) {
  const lines = publicWords(output)
    .split('\n')
    .filter(line => line.trim());
  const at = lines.findIndex(line => /error|cannot find|failed/i.test(line));
  return lines.slice(Math.max(at, 0), Math.max(at, 0) + 6).join('\n');
}

/** Runs a command to its end, or to its time limit. */
function run(command, args, { env = {}, limit, shell = false }) {
  return new Promise((resolve, reject) => {
    // Its own process group, so it is stopped with all it started, and nothing else is.
    const child = spawn(command, args, { cwd: ROOT, env: { ...process.env, ...env }, detached: true, shell });
    running = child.pid;
    if (running) noteRun(running);
    let output = '';
    let hung = false;
    const keep = data => (output = (output + data).slice(-200_000));
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    const timer = setTimeout(() => {
      hung = true;
      stopGroup(child.pid);
    }, limit);
    child.on('error', reject);
    child.on('close', code => {
      clearTimeout(timer);
      running = null;
      resolve({ code, output, hung });
    });
  });
}

/** Runs a command that writes a JSON report; report is null when it never got that far. */
async function runForReport(args, reportVariable, options) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-prove-'));
  const file = path.join(folder, 'report.json');
  try {
    const args_ = args.map(a => a.replace('{folder}', folder));
    const ended = await run('npx', args_, { ...options, env: { ...options.env, [reportVariable]: file } });
    return { ...ended, report: fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null };
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

/** A test's name as a pattern. " > " stands between a group and its test. */
const patternOf = name =>
  name
    .split(' > ')
    .map(part => part.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&'))
    .join('.*');

function answer({ output, hung }, tests, loadErrors) {
  const ran = tests.some(t => t.state === 'passed' || t.state === 'failed');
  return {
    tests,
    hung,
    broke: ran ? '' : short(loadErrors) || firstError(output) || 'No test of that name was found.',
  };
}

/* ---------------------------------------------------------------- vitest */

function vitestFailure(errors) {
  const [chain] = errors;
  if (!chain) return { kind: 'crash', says: 'It failed and gave no error.' };
  const assertion = chain.find(e => e.name.startsWith('AssertionError'));
  if (assertion) return { kind: 'assertion', says: short(firstLine(assertion.message)) };
  const last = chain.at(-1);
  const timeout = last.name === 'TestTimeoutError' || /^(?:Test|Hook) timed out in/.test(last.message);
  return { kind: timeout ? 'timeout' : 'crash', says: short(`${last.name}: ${last.message}`) };
}

async function vitest({ test, name }, limit) {
  const args = ['vitest', 'run', test, '--maxWorkers=1', '--reporter=./scripts/prove/vitest-reporter.mjs'];
  if (name) args.push('-t', patternOf(name));
  const ended = await runForReport(args, 'FV_PROVE_REPORT', { limit });
  const { tests = [], errors = [] } = ended.report ?? {};
  return answer(
    ended,
    tests.map(t => ({ ...t, failure: t.state === 'failed' ? vitestFailure(t.errors) : null })),
    errors.map(([e]) => `${e.name}: ${e.message}`).join('\n'),
  );
}

/* ---------------------------------------------------------------- Playwright */

/* An expect that failed because what it looked for was not on the page, or none of it was. A fault that stops the whole
   page from drawing fails this way too, so a person has to read it. */
const MISSING = /element\(s\) not found|toHaveCount\([\s\S]*^Received: +0$/m;
const EXPECT = /^(?:Error: )?(?:AssertionError|expect(?:\.\w+)*\(\w*\)\.)/m;

function playwrightFailure({ status, error }) {
  const text = stripVTControlCharacters(error?.message ?? 'It failed and gave no error.');
  if (status === 'timedOut') return { kind: 'timeout', says: short(firstLine(text)) };
  if (!EXPECT.test(text)) return { kind: 'crash', says: short(text.split('\nCall log')[0]) };
  // The expect, with what it looked for and what it got.
  const lines = text.split('\n');
  const at = lines.findIndex(line => EXPECT.test(line));
  const facts = lines
    .slice(at + 1)
    .filter(line => /^(?:(?:Locator|Expected|Received|Error)\b[^:]*:|[-+] +\S)/.test(line));
  const says = short([lines[at].replace(/^Error: /, ''), ...facts].join('; '));
  return { kind: 'assertion', says, failedOn: MISSING.test(text) ? 'missing element' : undefined };
}

function playwrightTests(suite, groups = []) {
  const own = (suite.specs ?? []).map(({ title, file, line, tests }) => {
    const result = tests[0]?.results?.at(-1);
    const state = !result || result.status === 'skipped' ? 'skipped' : result.status === 'passed' ? 'passed' : 'failed';
    const failure = state === 'failed' ? playwrightFailure(result) : null;
    return { name: [...groups, title].join(' > '), title, file, line, state, failure };
  });
  return [...own, ...(suite.suites ?? []).flatMap(s => playwrightTests(s, [...groups, s.title]))];
}
const testsIn = report => (report?.suites ?? []).flatMap(file => playwrightTests(file));

/** The save tests' own config, and how far above their site's port their database's is (e2e-saves/local-database.js). */
const SAVES = 'playwright.saves.config.js';
const DATABASE_ABOVE = 45_000;

/** Two ports free, the second `apart` above the first: today's app and the new one (e2e/new-app.js), or a save test's site
    and its database. */
async function freePort(apart) {
  const isFree = port =>
    new Promise(resolve => {
      const server = net.createServer().once('error', () => resolve(false));
      server.listen(port, () => server.close(() => resolve(true)));
    });
  // The highest port there is: 65,535.
  const [from, to] = [10_000, Math.min(40_000, 65_535 - apart)];
  for (;;) {
    const port = from + Math.floor(Math.random() * (to - from));
    if ((await isFree(port)) && (await isFree(port + apart))) return String(port);
  }
}

async function playwright({ test, name, config: given }, limit) {
  const config = given ?? (test.startsWith('e2e-saves/') ? SAVES : undefined);
  const args = ['playwright', 'test', '--reporter=json', '--workers=1', '--retries=0', '--output={folder}/results'];
  if (config) args.push('--config=' + config);
  // With no PORT, a run may use a server that is already up, and that one was built without the fault.
  const options = {
    limit,
    env: { PORT: process.env.PORT || (await freePort(config === SAVES ? DATABASE_ABOVE : 1000)) },
  };
  const go = more => runForReport([...args, ...more], 'PLAYWRIGHT_JSON_OUTPUT_FILE', options);
  let where = [test];
  if (name) {
    // By its line, not its name: a run that names a test with -g builds today's app too (scripts/new-app-only.mjs).
    const listed = await go(['--list', '--grep=' + patternOf(name), test]);
    const found = testsIn(listed.report);
    if (!found.length) return answer(listed, [], (listed.report?.errors ?? []).map(e => e.message).join('\n'));
    where = found.every(t => test.endsWith(t.file))
      ? [...new Set(found.map(t => `${test}:${t.line}`))]
      : ['--grep=' + patternOf(name), test];
  }
  const ended = await go(where);
  const errors = ended.report?.errors ?? [];
  // A build that failed says so only in what it printed.
  const why = errors.map(e => e.message).filter(message => !/config\.webServer/.test(message));
  return answer(ended, testsIn(ended.report), why.join('\n'));
}

/* ---------------------------------------------------------------- anything else */

/** The caller's own command: green when it exits 0; its assertion is the first line their pattern finds. */
async function generic({ name, run: command, assertion }, limit) {
  const { code, output, hung } = await run(command, [], { limit, shell: true });
  const line = publicWords(output)
    .split('\n')
    .find(l => new RegExp(assertion).test(l));
  const failure = line ? { kind: 'assertion', says: short(line) } : { kind: 'crash', says: firstError(output) };
  const state = code === 0 ? 'passed' : 'failed';
  return { hung, broke: '', tests: [{ name, title: name, state, failure: state === 'failed' ? failure : null }] };
}

export function runnerOf({ test, run: command }) {
  if (command) return 'generic';
  if (/\.test\.[jt]sx?$/.test(test)) return 'vitest';
  if (/\.spec\.[jt]sx?$/.test(test)) return 'playwright';
  throw new Refused(`${test} is neither a vitest file nor a Playwright spec. Give --run and --assertion.`);
}

/** Runs what is asked. `limit` is in milliseconds. */
export const runTests = (asked, limit) => ({ vitest, playwright, generic })[runnerOf(asked)](asked, limit);
