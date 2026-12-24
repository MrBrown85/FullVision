// Runs named test files on GitHub, waits, and exits with the result: 0 as expected, 1 not, 2 the tests never ran.
//   node scripts/proof.mjs unit tests/calc.test.js tests/door.test.js
//   node scripts/proof.mjs browser e2e/new-help.spec.js -g "opens large" --ref my-branch --red 1a2b3c4
// The commit is this worktree's own unless --ref names one, and must be pushed: never push one that has to stay private
// until its fix is live. --red names a commit without the fix, where every file must fail.
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';

const options = {
  ref: { type: 'string', default: 'HEAD' },
  red: { type: 'string' },
  grep: { type: 'string', short: 'g' },
};
const { values, positionals } = parseArgs({ options, allowPositionals: true });
const [kind, ...files] = positionals;
const run = (command, ...args) => execFileSync(command, args, { encoding: 'utf8', maxBuffer: 1e9 }).trim();
const stop = why => (console.error(why), process.exit(2));
if (!['unit', 'browser'].includes(kind) || !(files.length || values.grep))
  stop('Say unit or browser, then the test files, or -g and a title.');

/** The whole commit GitHub has for a name. A commit of this worktree's goes by its own number, so an unpushed one stops. */
function pushed(name) {
  try {
    const here = name === 'HEAD' ? run('git', 'rev-parse', 'HEAD') : name;
    return run('gh', 'api', `repos/{owner}/{repo}/commits/${encodeURIComponent(here)}`, '--jq', '.sha');
  } catch {
    return stop(`GitHub does not have ${name}. Push it first.`);
  }
}
const wait = () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 15_000);
function start(ref, want) {
  // Four runs at once, so none holds up a merge. The line is here: GitHub's own keeps one run waiting and drops the rest.
  const going = () =>
    JSON.parse(run('gh', 'run', 'list', '--workflow', 'proof.yml', '--limit', '30', '--json', 'status'));
  while (going().filter(({ status }) => status !== 'completed').length >= 4) wait();
  const asked = { ref, kind, files: JSON.stringify(files.length ? files : ['']), grep: values.grep ?? '' };
  const fields = Object.entries(asked).flatMap(([name, value]) => ['-f', `${name}=${value}`]);
  const url = /https:\S+\/runs\/(\d+)/.exec(run('gh', 'workflow', 'run', 'proof.yml', '--ref', 'main', ...fields));
  if (!url) stop('GitHub gave no run. See the Actions tab.');
  console.log(`${want === 'success' ? 'Green' : 'Red'} expected on ${ref.slice(0, 9)}: ${url[0]}`);
  return { id: url[1], want };
}
function result({ id, want }) {
  let view;
  while ((view = JSON.parse(run('gh', 'run', 'view', id, '--json', 'status,jobs'))).status !== 'completed') wait();
  return view.jobs.map(({ name, steps, databaseId }) => {
    const step = title => steps.find(each => each.name === title)?.conclusion;
    const got = step('Check that a test ran') === 'success' ? step('Run the tests') : 'never ran';
    console.log(`\n${got === want ? 'As expected' : 'NOT AS EXPECTED'}: ${name} ${got}`);
    if (got === 'never ran') {
      console.log(`Stopped at: ${steps.find(each => /failure|cancelled/.test(each.conclusion))?.name ?? 'the start'}`);
      return 2;
    }
    const log = run('gh', 'run', 'view', '--job', databaseId, '--log').split('\n');
    const lines = log.map(line => line.replace(/^.*?Z /, '')).filter(line => !/^\S*(?:##|\[36;1m)/.test(line));
    const telling = lines.filter(line => /\d (?:passed|failed)\b|^ FAIL |^ +\d+\) |Error: /.test(line));
    console.log([...new Set(telling)].slice(-40).join('\n'));
    return got === want ? 0 : 1;
  });
}
const commits = [[pushed(values.ref), 'success'], ...(values.red ? [[pushed(values.red), 'failure']] : [])];
process.exit(Math.max(...commits.map(each => start(...each)).flatMap(result)));
