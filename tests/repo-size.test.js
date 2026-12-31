/**
 * The repo stays small: each top-level folder has a number of lines of code it may not pass, about 5% over what it
 * held on Dec 31 2026. Not counted: a vendor's code, data, fixtures, and files a script makes.
 */
import { execFileSync } from 'node:child_process';
import { expect, it } from 'vitest';

const LIMITS = {
  '.storybook': 100,
  _dev: 1000,
  app: 6900,
  'data-api': 34800,
  database: 50600,
  e2e: 58800,
  'e2e-live': 400,
  'e2e-perf': 600,
  'e2e-saves': 10100,
  'e2e-visual': 400,
  features: 178300,
  ios: 46400,
  layer: 13800,
  netlify: 200,
  s: 58600,
  scripts: 26300,
  shared: 52200,
  supabase: 9500,
  'teacher-mobile': 31900,
  tests: 98300,
  'the top folder': 7300,
  types: 6900,
  ui: 7100,
};
const CODE = /\.(ts|tsx|js|mjs|swift|sql|css|html|sh|py)$/;
const NOT_COUNTED =
  /^(vendor|data|docs|assets)\/|fixtures?[/.-]|^curriculum_data\.js|^types\/database\.d\.ts|^shared\/(bank-[^/]*|comment-bank)\.js/;

it('keeps each folder within its number of lines', () => {
  // Each file's name and how many lines it has. Git reads them all at once: one by one takes many seconds on a busy Mac.
  const counted = execFileSync('git', ['grep', '-Icz', ''], { encoding: 'utf8', maxBuffer: 1e8 });
  const lines = {};
  for (const [, file, count] of counted.matchAll(/^(.+)\0(\d+)$/gm)) {
    if (!CODE.test(file) || NOT_COUNTED.test(file)) continue;
    const folder = file.includes('/') ? file.split('/')[0] : 'the top folder';
    lines[folder] = (lines[folder] ?? 0) + Number(count);
  }
  const over = Object.keys(lines).filter(folder => !(lines[folder] <= LIMITS[folder]));
  const said = over.map(folder => `${folder} has ${lines[folder]} lines of code; its limit is ${LIMITS[folder] ?? 0}.`);
  const todo =
    'Take out what is not used, or raise the number in tests/repo-size.test.js and say why in the pull request.';
  expect(said, `${said.join(' ')} ${todo}`).toEqual([]);
});
