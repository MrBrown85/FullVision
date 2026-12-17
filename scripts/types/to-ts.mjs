// scripts/types/to-ts.mjs: renames the app's files from .js to .ts and moves their JSDoc types into TypeScript
// (docs/plans/ts-rename-plan.md, step 1). Re-runnable on a clean checkout:
//
//   node scripts/types/to-ts.mjs            convert, then report the type errors left and run the proof
//
// The steps, each a script in scripts/types/to-ts/:
//   convert-all     rename (the files that stay .js are listed there), point imports at the new names, bracket
//                   lone arrow parameters, split one-line labels, then TypeScript 5.9's own fixes ("convert typedef
//                   to type", "annotate with type from JSDoc") and casts to `as`
//   post-optional   a parameter some call leaves out becomes optional, as JavaScript let it be
//   post-fields     a class field set in a method is declared (`declare x: T`), with the type JavaScript gave it
//   post-typedefs   a typedef the project-wide run skipped, converted file by file
//   post-types      a type written inside a function moves to the top of its file and is exported, as a JSDoc
//                   typedef was; Object<K, V> becomes Record<K, V>
//   post-jsdoc      the JSDoc types now in the code come out of the comments; the words stay
//   post-params     a parameter TypeScript calls an implicit any gets the type JavaScript gave it
//   post-names      a file name the code holds as text (the router's lists) follows the file to .ts
// Then scripts/types/to-ts-refs.mjs points the tests, scripts, pages and docs at the new names, and Prettier runs.
// TypeScript 7 has no API for these fixes, so they run on TypeScript 5.9 (installed below); the check stays on 7.
// scripts/types/prove-ts.mjs then proves each file runs the same code as its .js.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
// TypeScript 5.9 for its fixes, installed once in a temp folder: as a package of the repo its `tsc` would take the
// place of TypeScript 7's.
const ts5 = path.join(os.tmpdir(), 'fv-typescript-5.9.3');
if (!fs.existsSync(path.join(ts5, 'node_modules/typescript/package.json')))
  execFileSync(
    'npm',
    ['install', '--prefix', ts5, '--no-save', '--ignore-scripts', '--no-audit', '--no-fund', 'typescript@5.9.3'],
    { stdio: 'inherit' },
  );
process.env.FV_TS5 = path.join(ts5, 'node_modules/typescript');
const steps = path.join(import.meta.dirname, 'to-ts');
const run = (script, ...args) =>
  execFileSync(process.execPath, ['--max-old-space-size=8192', path.join(steps, script), ...args], {
    cwd: root,
    stdio: ['ignore', 'inherit', 'inherit'],
  });

if (
  execFileSync('git', ['status', '--porcelain', '--', 'shared', 'teacher', 'teacher-mobile', 's'], {
    cwd: root,
    encoding: 'utf8',
  }).trim()
) {
  console.error('The app folders have changes: commit or set them aside first, so the run starts from HEAD.');
  process.exit(1);
}
// post-fields reads the types JavaScript gave each field from the files as they were
const before = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-to-ts-'));
execFileSync(
  'sh',
  ['-c', `git archive HEAD shared teacher teacher-mobile s types tsconfig.json | tar -x -C "${before}"`],
  { cwd: root },
);
fs.symlinkSync(path.join(root, 'node_modules'), path.join(before, 'node_modules'));

run('convert-all.cjs', root);
run('post-optional.cjs', root);
run('post-fields.cjs', root, before);
const list = path.join(before, 'ts-files.txt');
const tsFiles = execFileSync(
  'git',
  ['ls-files', '-co', '--exclude-per-directory=.gitignore', 'shared', 'teacher', 'teacher-mobile', 's'],
  { cwd: root, encoding: 'utf8' },
)
  .split('\n')
  .filter(f => f.endsWith('.ts') && !f.endsWith('.d.ts'));
fs.writeFileSync(list, tsFiles.join('\n') + '\n');
run('post-typedefs.cjs', root, list);
run('post-types.cjs', root, list);
run('post-optional.cjs', root);
run('post-jsdoc.cjs', root, list);
run('post-params.cjs', root, before);
run('post-names.cjs', root, list);
fs.rmSync(before, { recursive: true, force: true });
execFileSync(process.execPath, [path.join(root, 'scripts/types/to-ts-refs.mjs')], { cwd: root, stdio: 'inherit' });
execFileSync('npx', ['prettier', '--log-level', 'warn', '--write', ...tsFiles], { cwd: root, stdio: 'inherit' });
console.log(`converted ${tsFiles.length} files; next: npm run typecheck, node scripts/types/prove-ts.mjs --base HEAD`);
