// scripts/types/to-ts-refs.mjs: after scripts/types/to-ts.mjs renames the app's files, point everything outside the
// app folders at the new names (docs/plans/ts-rename-plan.md, step 1). Re-runnable: it changes only a path whose .js
// is gone and whose .ts is there.
//
//   node scripts/types/to-ts-refs.mjs
//
// It rewrites `teacher/ui.js` to `teacher/ui.ts`, written from the root or relative (`../shared/calc.js`), in the
// tests, the browser specs, the scripts, the type folders, the pages, the configs and the current docs (CLAUDE.md,
// docs/ARCHITECTURE.md, docs/testing.md). Plans, decisions, status and release notes are history and keep the names
// they were written with. It also renames each file's size limit, tests/size-baseline/<path>.js.json, to .ts.json.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const APP = /^(shared|teacher|teacher-mobile|s)\//;
const WHERE = ['tests', 'e2e', 'e2e-real', 'scripts', 'types', 'netlify', 'help', 'supabase'];
const FILES = [
  'CLAUDE.md',
  'docs/ARCHITECTURE.md',
  'docs/testing.md',
  'sw.js',
  'vite.config.mjs',
  'eslint.config.mjs',
  'tsconfig.json',
  'package.json',
  'playwright.config.mjs',
  'vitest.config.mjs',
  'netlify.toml',
];

const listed = execFileSync('git', ['ls-files', '-co', '--exclude-per-directory=.gitignore'], {
  cwd: root,
  encoding: 'utf8',
})
  .split('\n')
  .filter(Boolean);
const exists = rel => fs.existsSync(path.join(root, rel));
const renamed = new Set(
  listed
    .filter(f => APP.test(f) && f.endsWith('.ts') && !f.endsWith('.d.ts') && !exists(f.replace(/\.ts$/, '.js')))
    .map(f => f.replace(/\.ts$/, '')),
);

const targets = listed.filter(
  f =>
    (WHERE.some(d => f.startsWith(d + '/')) || FILES.includes(f) || /^[^/]+\.html$/.test(f)) &&
    /\.(js|mjs|cjs|ts|json|html|md|toml|yml|yaml)$/.test(f) &&
    !f.startsWith('tests/size-baseline/') &&
    !f.startsWith('scripts/types/to-ts') &&
    exists(f),
);
// an app path ending .js, not part of a longer name (tests/x.js is not s/x.js)
const REF = /(^|[^A-Za-z0-9_.-])((?:\.\.?\/)*(?:\/)?)((?:shared|teacher|teacher-mobile|s)\/[A-Za-z0-9_./-]+?)\.js\b/g;
let files = 0,
  refs = 0;
for (const rel of targets) {
  const text = fs.readFileSync(path.join(root, rel), 'utf8');
  const out = text.replace(REF, (m, before, lead, p) => {
    if (!renamed.has(p)) return m;
    refs++;
    return `${before}${lead}${p}.ts`;
  });
  if (out !== text) {
    fs.writeFileSync(path.join(root, rel), out);
    files++;
  }
}
let limits = 0;
for (const p of renamed) {
  const was = path.join(root, 'tests/size-baseline', p + '.js.json');
  if (fs.existsSync(was)) {
    fs.renameSync(was, path.join(root, 'tests/size-baseline', p + '.ts.json'));
    limits++;
  }
}
console.log(
  `renamed files ${renamed.size}; references changed ${refs} in ${files} files; size limits renamed ${limits}`,
);
