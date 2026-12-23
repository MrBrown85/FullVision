// The rebuild's code rules, all of them (docs/new-code.md). They read app/, data-api/, features/ and ui/, and the
// ticks in docs/plans/; the app in teacher/, teacher-mobile/, s/ and shared/ keeps its own checks.
//
//   node scripts/new-code/check.mjs          everything, as a pull request runs it
//   node scripts/new-code/check.mjs --fast   all but unused code, as an edit and a commit run it
//
// Exits 1 with what is wrong, 0 when clean or when there is no new code yet.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { copyProblems } from './copies.mjs';
import { structureProblems } from './structure.mjs';
import { owedWords, tickProblems } from './ticks.mjs';

const REPO = path.resolve(import.meta.dirname, '../..');
export const DIRS = ['app', 'data-api', 'features', 'ui'];

/** Every file under the new folders of `root`, as paths from it. */
export function newFiles(root = REPO) {
  return DIRS.filter(d => fs.existsSync(path.join(root, d))).flatMap(d =>
    fs
      .readdirSync(path.join(root, d), { recursive: true, withFileTypes: true })
      .filter(e => e.isFile() && e.name !== '.DS_Store')
      .map(e => path.relative(root, path.join(e.parentPath, e.name)).split(path.sep).join('/')),
  );
}

function run(root, tool, args) {
  return new Promise(resolve => {
    const child = spawn(path.join(REPO, 'node_modules/.bin', tool), args, { cwd: root });
    let out = '';
    child.stdout.on('data', d => (out += d));
    child.stderr.on('data', d => (out += d));
    child.on('error', e => resolve({ out: String(e), failed: true }));
    child.on('close', code => resolve({ out: out.trim(), failed: code !== 0 }));
  });
}

/* The current app is checked by the old, looser settings (npm run typecheck). data-api/ imports shared/, which imports a
   few files of teacher/ and s/, so all of it is read here under these stricter ones and its errors are left out. Every
   other line counts, whatever it names. */
const CURRENT_APP = /^(shared|teacher|teacher-mobile|s|types)\/\S+\(\d+,\d+\)/;
/* A page rule imports the door, which runs in a browser and is checked as such above. Only the rule's own lines count. */
const PAST_THE_PAGE = /^(data-api|shared|teacher|teacher-mobile|s|types)\/\S+\(\d+,\d+\)/;
async function types(root, config, notMine = CURRENT_APP) {
  const { out, failed } = await run(root, 'tsc', ['-p', path.join(root, config), '--pretty', 'false']);
  if (!failed) return '';
  const errors = out.split('\n').filter(l => /error TS\d+/.test(l));
  if (!errors.length) return out;
  return errors.filter(l => !notMine.test(l)).join('\n');
}

const report = async (...args) => {
  const { out, failed } = await run(...args);
  return failed ? out : '';
};

/** Every check on `root`: [{ name, problems }], problems '' when clean. */
export async function checkNewCode({ root: folder = REPO, fast = false } = {}) {
  const root = fs.realpathSync(folder); // the tools print paths from the real folder, not a link to it
  const files = newFiles(root);
  if (!files.length) return [];
  const dirs = DIRS.filter(d => files.some(f => f.startsWith(d + '/')));
  const has = re => files.some(f => re.test(f));
  const jobs = {
    Files: async () => structureProblems(root, files).join('\n'),
    Ticks: async () => tickProblems(root).join('\n'),
    Copies: async () => copyProblems(root, files).join('\n'),
  };
  if (has(/\.tsx?$/)) {
    jobs.Types = () => types(root, 'tsconfig.new-code.json');
    jobs.Lint = () =>
      report(root, 'oxlint', [
        '-c',
        '.oxlintrc.json',
        '--tsconfig',
        'tsconfig.new-code.json',
        '--format',
        'unix',
        ...dirs,
      ]);
  }
  if (has(/^features\/[^/]+\/model\/.*\.ts$/))
    jobs['Page rules without a browser'] = () => types(root, 'tsconfig.model.json', PAST_THE_PAGE);
  if (has(/\.css$/))
    jobs.Styles = () =>
      report(root, 'stylelint', [
        '--config',
        '.stylelintrc.json',
        '--formatter',
        'unix',
        `{${dirs.join(',')},}/**/*.css`,
      ]);
  if (!fast) jobs['Unused code'] = () => report(root, 'knip', ['--no-progress', '--reporter', 'compact']);
  return Promise.all(Object.entries(jobs).map(async ([name, job]) => ({ name, problems: await job() })));
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const results = await checkNewCode({ fast: process.argv.includes('--fast') });
  const bad = results.filter(r => r.problems);
  for (const r of bad) console.error(`\n${r.name}\n${r.problems}`);
  if (bad.length) console.error('\nThe rules, and how to fix each: docs/new-code.md');
  else
    console.log(
      results.length
        ? `New code: ${results.map(r => r.name).join(', ')}. All clean. ${owedWords(REPO)}`
        : 'No new code yet.',
    );
  process.exit(bad.length ? 1 : 0);
}
