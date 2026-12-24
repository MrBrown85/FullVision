// Runs named test files on GitHub, waits, and exits with the result: 0 as expected, 1 not, 2 the tests never ran.
//   node scripts/proof.mjs unit tests/calc.test.js tests/door.test.js
//   node scripts/proof.mjs browser e2e/new-help.spec.js -g "opens large" --ref my-branch
//   node scripts/proof.mjs unit tests/calc.test.js --red 1a2b3c4 --fails "a Draft never counts" --fails "nor a blank"
//   node scripts/proof.mjs swift mac students teachers     (builds each app with its tests on GitHub's Macs, runs none)
// The commit is this worktree's own unless --ref names one, and must be pushed: never push one that has to stay private
// until its fix is live. --red names a commit without the fix. Every test whose name holds a --fails text must fail there
// and pass on the other commit; one failing test in a file says nothing of the rest.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const WORKFLOW_ON = 'main';
const APPS = ['mac', 'students', 'teachers'];
/** How many runs may go at once, so a merge still finds machines. A Swift run takes one of the account's five Macs. */
const AT_ONCE = { swift: 2, tests: 8 };
const run = (command, ...args) =>
  execFileSync(command, args, { encoding: 'utf8', maxBuffer: 1e9, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const stop = why => (console.error(why), process.exit(2));

/** Every test in a runner's own JSON report: its name, whether it passed, failed or was skipped, and where it failed.
    A file that did not load is `broken`: no test in it ran. */
export function readReport(report) {
  const tests = [];
  const broken = [];
  const short = file => file.replace(/^(?:file:\/\/)?\/home\/runner\/work\/[^/]+\/[^/]+\//, '');
  const first = text => (text ?? '').replace(/\u001b\[[\d;]*m/g, '').split('\n')[0];
  for (const { name, message, assertionResults } of report.testResults ?? []) {
    if (!assertionResults.length) broken.push(`${short(name)}: ${first(message)}`);
    for (const { ancestorTitles, title, status, failureMessages } of assertionResults) {
      const frames = [...failureMessages.join('\n').matchAll(/([^\s(]+):(\d+):\d+\)?$/gm)].map(([, file, line]) => [
        short(file),
        line,
      ]);
      const at = (frames.find(([file]) => file === short(name)) ?? frames[0])?.join(':');
      const how = status === 'passed' || status === 'failed' ? status : 'skipped';
      tests.push({ name: [...ancestorTitles, title].join(' > '), how, at, why: first(failureMessages[0]) });
    }
  }
  const suite = ({ suites = [], specs = [], title, file }, above) => {
    const names = title && title !== file ? [...above, title] : above;
    for (const spec of specs)
      for (const { status, results } of spec.tests) {
        const error = results.at(-1)?.error;
        const at = error?.location && `${short(error.location.file)}:${error.location.line}`;
        const how = status === 'skipped' ? 'skipped' : status === 'expected' ? 'passed' : 'failed';
        tests.push({ name: [...names, spec.title].join(' > '), how, at, why: first(error?.message) });
      }
    for (const each of suites) suite(each, names);
  };
  if (report.suites) suite(report, []);
  if (report.suites && !tests.length) broken.push(...report.errors.map(({ message }) => first(message)));
  return { tests, broken };
}

/** What the named tests did on both commits: the exit code, and what to say of each name. */
export function judge(fails, red, green) {
  const found = (tests, text) =>
    tests.filter(
      ({ name, how }) => how !== 'skipped' && (name.includes(text) || name.replaceAll(' > ', ' ').includes(text)),
    );
  const said = fails.map(text => {
    const before = found(red, text);
    const after = found(green, text);
    if (!before.length) return [2, `"${text}" matches no test that ran without the fix`];
    if (!after.length) return [2, `"${text}" matches no test that ran with the fix`];
    const slipped = before.filter(({ how }) => how === 'passed');
    if (slipped.length) return [1, `"${text}" PASSED without the fix: ${slipped.map(({ name }) => name).join('; ')}`];
    if (after.some(({ how }) => how === 'failed')) return [1, `"${text}" fails with the fix too`];
    return [0, `"${text}" failed without the fix and passes with it (${before.length})`];
  });
  return { code: Math.max(0, ...said.map(([code]) => code)), lines: said.map(([, line]) => line) };
}

/** The whole commit GitHub has for a name. A commit of this worktree's goes by its own number, so an unpushed one stops. */
function pushed(name) {
  try {
    const here = name === 'HEAD' ? run('git', 'rev-parse', 'HEAD') : name;
    return run('gh', 'api', `repos/{owner}/{repo}/commits/${encodeURIComponent(here)}`, '--jq', '.sha');
  } catch {
    return stop(`GitHub does not have ${name}. Push it first.`);
  }
}
const wait = seconds => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, seconds * 1000);
/** What GitHub says, asked again for five minutes: it can answer 404 for a run it has just made. */
function ask(...args) {
  for (let tries = 1; ; tries++)
    try {
      return run('gh', ...args);
    } catch (error) {
      if (tries === 20) throw error;
      wait(15);
    }
}
function start(ref, { kind, files, grep }) {
  // The line is here: GitHub's own keeps one run waiting and drops the rest. Every agent shares 5,000 questions an
  // hour, so each wait asks one short one. A run's title starts with its kind.
  const build = kind === 'swift';
  const alike = `select(.status != "completed" and (.display_title | startswith("swift ")) == ${build})`;
  const going = ['--jq', `[.workflow_runs[] | ${alike}] | length`];
  const line = 'repos/{owner}/{repo}/actions/workflows/proof.yml/runs?per_page=50';
  while (+ask('api', line, ...going) >= (build ? AT_ONCE.swift : AT_ONCE.tests)) wait(60);
  const asked = { ref, kind, files: JSON.stringify(files.length ? files : ['']), grep: grep ?? '' };
  const key = createHash('sha256').update(JSON.stringify(asked)).digest('hex').slice(0, 20);
  const fields = Object.entries({ ...asked, key }).flatMap(([name, value]) => ['-f', `${name}=${value}`]);
  const url = /https:\S+\/runs\/(\d+)/.exec(run('gh', 'workflow', 'run', 'proof.yml', '--ref', WORKFLOW_ON, ...fields));
  if (!url) stop('GitHub gave no run. See the Actions tab.');
  return { id: url[1], url: url[0] };
}
/** The run's machines, once it is over: each that never got to the step that gives the answer, and the rest's files. */
function over(id, answered) {
  while (ask('api', `repos/{owner}/{repo}/actions/runs/${id}`, '--jq', '.status') !== 'completed') wait(20);
  const { jobs } = JSON.parse(ask('run', 'view', id, '--json', 'jobs'));
  const lost = jobs.flatMap(({ name, steps, conclusion }) => {
    if (conclusion === 'skipped') return []; // the other kind's job
    if (steps.find(each => each.name === answered)?.conclusion === 'success') return [];
    return `${name} stopped at: ${steps.find(each => /failure|cancelled/.test(each.conclusion))?.name ?? 'the start'}`;
  });
  const folder = mkdtempSync(join(tmpdir(), 'fv-proof-'));
  if (lost.length < jobs.filter(({ conclusion }) => conclusion !== 'skipped').length)
    ask('run', 'download', id, '--dir', folder);
  return { lost, folder };
}
function result(id) {
  const { lost, folder } = over(id, 'Check that a test ran');
  if (lost.length) return { tests: [], broken: [], lost };
  const reports = readdirSync(folder).map(name =>
    readReport(JSON.parse(readFileSync(join(folder, name, 'ran.json'), 'utf8'))),
  );
  const tests = reports.flatMap(each => each.tests);
  // The runner's own exit code: it also fails for an error outside every test. The run itself stays green.
  const failed = readdirSync(folder).some(name => readFileSync(join(folder, name, 'code.txt'), 'utf8').trim() !== '0');
  return { tests, broken: reports.flatMap(each => each.broken), lost, failed };
}
function show(title, { tests, broken, lost }) {
  const of = want => tests.filter(({ how }) => how === want);
  console.log(`\n${title}: ${of('failed').length} failed, ${of('passed').length} passed`);
  for (const { name, at, why } of of('failed')) console.log(`  ✗ ${name}\n      at ${at ?? 'an unknown line'}: ${why}`);
  for (const { name } of of('passed')) console.log(`  ✓ ${name}`);
  for (const line of [...broken, ...lost]) console.log(`  Did not run: ${line}`);
}
/** What each app's build said (its name, exit code and errors): the exit code to end on, and what to print. An app with
    no answer is never taken for one that builds. */
export function readBuilds(apps, builds, lost) {
  const lines = builds.flatMap(({ app, code, errors }) => {
    const said = errors
      .replaceAll(/\/Users\/runner\/work\/[^/]+\/[^/]+\//g, '')
      .split('\n')
      .filter(Boolean);
    return code === '0'
      ? [`${app} builds with its tests`]
      : [`${app} does NOT build`, ...said.map(line => `  ${line}`)];
  });
  const code = builds.some(each => each.code !== '0') ? 1 : builds.length < apps.length ? 2 : 0;
  return { code, lines: [...lines, ...lost.map(line => `Did not run: ${line}`)] };
}
function swift(ref, apps) {
  const { id, url } = start(ref, { kind: 'swift', files: apps });
  console.log(`${apps.join(', ')} at ${ref.slice(0, 9)}: ${url}`);
  const { lost, folder } = over(id, 'Build it with its tests');
  const read = (app, file) => readFileSync(join(folder, app, file), 'utf8').trim();
  const builds = readdirSync(folder).map(app => ({
    app,
    code: read(app, 'code.txt'),
    errors: read(app, 'errors.txt'),
  }));
  const { code, lines } = readBuilds(apps, builds, lost);
  console.log(lines.join('\n') + (code ? `\nThe whole log: ${url}` : ''));
  process.exit(code);
}

function main() {
  process.on('uncaughtException', error => stop(error.message)); // never 1, which says a test failed
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      ref: { type: 'string', default: 'HEAD' },
      red: { type: 'string' },
      fails: { type: 'string', multiple: true, default: [] },
      grep: { type: 'string', short: 'g' },
    },
  });
  const [kind, ...files] = positionals;
  const { red, fails, grep } = values;
  if (kind === 'swift') {
    const apps = files.length ? files : ['mac'];
    if (red || fails.length || grep || !apps.every(app => APPS.includes(app)))
      stop(`swift takes only --ref and any of ${APPS.join(', ')}. It builds the tests and runs none.`);
    return swift(pushed(values.ref), apps);
  }
  if (!['unit', 'browser'].includes(kind) || !(files.length || grep))
    stop('Say unit or browser, then the test files, or -g and a title. Or swift, then mac, students or teachers.');
  if (red && !fails.some(Boolean))
    stop(
      '--red needs --fails "title" for each test the fix is for: one failing test in a file says nothing of the rest.',
    );
  if ((!red && fails.length) || fails.includes('')) stop('--fails goes with --red, and names a test.');
  const commits = [pushed(values.ref), ...(red ? [pushed(red)] : [])];
  const [withFix, without] = commits.map((ref, at) => {
    const { id, url } = start(ref, { kind, files, grep });
    console.log(`${at ? 'Without the fix' : 'To pass'}, ${ref.slice(0, 9)}: ${url}`);
    return id;
  });
  const green = result(withFix);
  show('Should pass', green);
  let code = green.lost.length ? 2 : green.failed ? 1 : 0;
  if (without) {
    const before = result(without);
    show('Without the fix', before);
    const named = judge(fails, before.tests, green.tests);
    console.log('\n' + named.lines.join('\n'));
    code = Math.max(code, named.code);
  }
  console.log(`\n${['As expected', 'NOT AS EXPECTED', 'NO ANSWER: what was asked did not run'][code]}`);
  process.exit(code);
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main();
