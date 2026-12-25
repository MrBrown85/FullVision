// scripts/prove.mjs: proves a test can fail, and keeps the proof (docs/testing.md, "Proving a test can fail").
//
//   npm run prove -- tests/a.test.js --name "the test's title" --file shared/x.ts --find 'a < b' --replace 'a <= b'
//   npm run prove -- e2e/a.spec.js --name "…" --file … --find … --replace …      # a browser test, the same way
//   npm run prove -- --check                                 # which proofs still stand; changes nothing
//   npm run prove -- --replay [--stale] [test files]         # plant each kept fault again
//   node scripts/prove.mjs --restore                         # after a run that was killed outright
//
// It runs the test on the code as it is (it must pass), plants the fault, and runs it again. The test must fail, and
// on an assertion: a crash, a syntax error or a timeout is not a proof. The file is then put back byte for byte, and
// the result goes in proofs/, at the test's own path.
//
//   --times 2          the text to find is there twice, and both are changed
//   --why "…"          what the fault would do to a teacher or student, in plain words
//   --checklist "…"    the checklist line the test stands for, such as "student-parity P13"
//   --allow-timeout    count a timeout, for a fault whose honest effect is that something never happens
//   --config=…         a Playwright config other than the usual one
//   --run '…' --assertion '…'   any other command, and the pattern its assertion failures match (a Swift test, say)
//
// With no --name, every test in the file runs, and each that fails on an assertion gets its own entry.
// It answers 0 for proved, 1 for not proved and 2 when it would not start. scripts/mutate.mjs plants faults by the
// thousand in the grade math; this plants the one a person chose.
import { parseArgs } from 'node:util';
import { Refused, checkFault, git, hashOf, inRepo, lineOf, plant, putBack } from './prove/fault.mjs';
import { refuseIfUnfinished, restore } from './prove/fault.mjs';
import { runTests, runnerOf, stopRunning } from './prove/runners.mjs';
import { readAll, save, standing } from './prove/records.mjs';

const MINUTE = 60_000;
const FIRST_LIMIT = 20 * MINUTE;
const GREEN = 'the test stayed green';

const text = { type: /** @type {const} */ ('string') };
const flag = { type: /** @type {const} */ ('boolean'), default: false };
const OPTIONS = {
  ...{ name: text, file: text, find: text, replace: text, times: text, why: text, checklist: text, config: text },
  ...{ run: text, assertion: text, 'allow-timeout': flag, check: flag, replay: flag, stale: flag, restore: flag },
};

const say = line => console.log(line);
const indent = words =>
  words
    .split('\n')
    .map(line => '    ' + line)
    .join('\n');

/* ---------------------------------------------------------------- one proof */

let stopping = false;

/** A run, unless a Ctrl-C has come: then nothing after it happens. */
async function runNow(asked, limit) {
  const result = await runTests(asked, limit);
  if (stopping) await new Promise(() => {});
  return result;
}

/** The tests meant: the one of exactly that name if there is one, or every one that ran. */
function meant(tests, name) {
  const ran = tests.filter(t => t.state !== 'skipped');
  const exact = ran.filter(t => t.name === name || t.title === name);
  return exact.length ? exact : ran;
}

/** What the faulted run says of one test that passed before it. */
function judge(run, name, allowTimeout) {
  const timeout = says => ({ proved: allowTimeout, reason: 'it ran out of time', says });
  if (run.hung) return timeout('The run went past its time limit and was stopped.');
  if (run.broke) return { proved: false, reason: 'the test never ran: the code did not load', says: run.broke };
  const test = run.tests.find(t => t.name === name);
  if (test?.state === 'passed') return { proved: false, reason: GREEN, says: '' };
  if (!test?.failure) return { proved: false, reason: 'the test never ran', says: '' };
  const { kind, says, failedOn } = test.failure;
  if (kind === 'timeout') return timeout(says);
  if (kind === 'crash') return { proved: false, reason: 'it failed on a crash, not on an assertion', says };
  return { proved: true, reason: '', says, failedOn };
}

/** The test on the code as it is. It must pass, or there is nothing to prove. */
async function greenFirst(asked) {
  say('1. The test, on the code as it is …');
  const started = Date.now();
  const run = await runNow(asked, FIRST_LIMIT);
  if (run.hung) throw new Refused('The test did not finish in 20 minutes on the code as it is.');
  if (run.broke) throw new Refused(`The test did not run on the code as it is.\n${indent(run.broke)}`);
  const tests = meant(run.tests, asked.name);
  const red = tests.find(t => t.state === 'failed');
  if (red)
    throw new Refused(`Already red before any fault, so nothing is proved: ${red.name}\n${indent(red.failure.says)}`);
  say(`   Green: ${tests.length === 1 ? tests[0].name : tests.length + ' tests'}`);
  return { names: tests.map(t => t.name), took: Date.now() - started };
}

function entryFor(asked, verdict) {
  const { source, fault, test, why, checklist, config, run, assertion, allowTimeout } = asked;
  return {
    ...{ source, fault, why, checklist, config, run, assertion, allowTimeout },
    line: lineOf(source, fault),
    result: verdict.proved ? 'proved' : 'not proved',
    reason: verdict.reason || undefined,
    failure: verdict.says || undefined,
    failedOn: verdict.failedOn,
    runner: runnerOf(asked),
    commit: git('rev-parse', '--short=9', 'HEAD'),
    date: new Date().toLocaleDateString('en-CA'),
    testHash: hashOf(test),
    sourceHash: hashOf(source),
  };
}

/** Says what became of each test, and keeps it. Returns whether anything was proved. */
function report(asked, verdicts) {
  // Of a whole file, only the tests that caught the fault: the others were not aimed at it.
  const aimed = verdicts.length === 1 ? verdicts : verdicts.filter(v => v.proved);
  if (!aimed.length) say(`NOT PROVED: none of the ${verdicts.length} tests failed on an assertion. Nothing was kept.`);
  if (!aimed.length && verdicts[0].says) say(`${indent(verdicts[0].reason)}\n${indent(verdicts[0].says)}`);
  for (const { name, ...verdict } of aimed) {
    say(verdict.proved ? `PROVED: ${name}` : `NOT PROVED: ${verdict.reason}. ${name}`);
    if (verdict.says) say(indent(verdict.says));
    if (verdict.failedOn)
      say('   What it looked for was not on the page. Be sure the fault did not simply stop the page from drawing.');
    const file = save(asked.test, name, entryFor(asked, verdict));
    say(file ? `   Kept in ${file}` : '   Not kept: another fault has already proved this test.');
  }
  return aimed.some(v => v.proved);
}

/** One test and one fault, start to finish. `asked` is the entry's own fields, with the test's file and name. */
async function prove(asked) {
  const { source, fault } = asked;
  checkFault(source, fault);
  const { names, took } = await greenFirst(asked);
  say(`2. The same, with the fault in ${source}, line ${lineOf(source, fault)} …`);
  let run;
  try {
    plant(source, fault, { builds: runnerOf(asked) === 'playwright' });
    run = await runNow(asked, 3 * took + 2 * MINUTE);
  } finally {
    if (!stopping) putBack();
  }
  say(`   ${source} is back as it was.`);
  return report(
    asked,
    names.map(name => ({ name, ...judge(run, name, !!asked.allowTimeout) })),
  );
}

/* ---------------------------------------------------------------- the kept proofs */

function check(only) {
  const all = readAll(only).map(entry => ({ ...entry, now: standing(entry) }));
  const count = (key, value) => all.filter(entry => entry[key] === value).length;
  const toRead = all.filter(entry => entry.result === 'proved' && entry.failedOn);
  const proved = count('result', 'proved') - toRead.length;
  say(
    `${all.length} kept: ${proved} proved, ${toRead.length} "proved, read by a person", ${count('result', 'not proved')} not proved.`,
  );
  say(`${count('now', 'fresh')} fresh, ${count('now', 'stale')} stale, ${count('now', 'broken')} broken.`);
  for (const { now, test, name, source } of all)
    if (now === 'stale') say(`stale   ${test}: ${name} (it or ${source} has changed since)`);
    else if (now === 'broken') say(`broken  ${test}: ${name} (the fault's text is no longer in ${source})`);
  if (toRead.length)
    say('\nProved, read by a person: what the test looked for was missing, as it would be from a blank page.');
  for (const { test, name, failure } of toRead) say(`read    ${test}: ${name}\n${indent(failure)}`);
}

/** Plants each kept fault again. A proof that cannot be tried is named, and its entry is left as it was. */
async function replay(only, staleOnly) {
  const all = readAll(only).filter(entry => !staleOnly || standing(entry) !== 'fresh');
  const missed = [];
  for (const [i, entry] of all.entries()) {
    const { test, name, source, fault, why, checklist, config, run, assertion, allowTimeout } = entry;
    say(`\n[${i + 1}/${all.length}] ${test}: ${name}`);
    try {
      inRepo(test);
      inRepo(source);
      if (!(await prove({ test, name, source, fault, why, checklist, config, run, assertion, allowTimeout })))
        missed.push(`${test}: ${name}`);
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      say(error.message);
      refuseIfUnfinished();
      missed.push(`${test}: ${name}`);
    }
  }
  say(`\n${all.length - missed.length} of ${all.length} proved again.`);
  for (const line of missed) say(`not proved  ${line}`);
  return !missed.length;
}

/* ---------------------------------------------------------------- the command line */

/** What was asked for on the command line, as `prove` takes it. */
function readAsked(values, [file, ...more]) {
  const { name, find, replace, why, checklist, config, run, assertion } = values;
  if (!file || more.length || !values.file || find === undefined || replace === undefined)
    throw new Refused('Give one test file, --file, --find and --replace. The top of scripts/prove.mjs has examples.');
  const test = inRepo(file);
  const source = inRepo(values.file);
  if (test === source) throw new Refused('Plant the fault in the app, not in the test.');
  if (/^e2e-(?:real|live)\//.test(test)) throw new Refused('That test uses the live database. No fault goes near it.');
  if (run && !(name && assertion)) throw new Refused('--run also needs --name and --assertion.');
  if (/\/(?:Users|home|private|tmp)\//.test(run ?? ''))
    throw new Refused('--run is kept in a public repository, so it cannot name a folder of this machine.');
  const times = values.times === undefined ? undefined : Number(values.times);
  if (times !== undefined && !(Number.isInteger(times) && times > 0)) throw new Refused('--times takes a number.');
  const allowTimeout = values['allow-timeout'] || undefined;
  const fault = { find, replace, ...(times && { times }) };
  return { test, name, source, fault, why, checklist, config, run, assertion, allowTimeout };
}

async function main() {
  const { values, positionals } = parseArgs({ options: OPTIONS, allowPositionals: true });
  if (values.restore) {
    const file = await restore();
    return say(file ? `${file} is back as it was.` : 'Nothing to put back.');
  }
  const only = values.check || values.replay ? positionals.map(inRepo) : [];
  if (values.check) return check(only);
  refuseIfUnfinished();
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, stop);
  const good = values.replay ? await replay(only, values.stale) : await prove(readAsked(values, positionals));
  process.exitCode = good ? 0 : 1;
}

/** Ctrl-C, or a kill that can be caught: the run is stopped, then the file goes back. */
async function stop() {
  if (stopping) return;
  stopping = true;
  await stopRunning();
  const file = putBack();
  say(file ? `\nStopped. ${file} is back as it was.` : '\nStopped.');
  process.exit(130);
}

await main().catch(error => {
  const known = error instanceof Refused || String(error.code).startsWith('ERR_PARSE_ARGS');
  console.error(known ? error.message : error);
  process.exitCode = 2;
});
