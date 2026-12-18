// How many `any` are written as types, file by file, the way the debt count
// counts them (countLooseTypes in scripts/debt-counts.mjs).
//   node scripts/types/count-any.mjs [FILE|DIR]…   (default: the whole app)
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { countLooseTypes } from '../debt-counts.mjs';

const args = process.argv.slice(2);
const files = execFileSync(
  'git',
  ['ls-files', '--', ...(args.length ? args : ['shared', 'teacher', 'teacher-mobile', 's', 'types'])],
  {
    encoding: 'utf8',
  },
)
  .split('\n')
  .filter(f => /\.ts$/.test(f) && f !== 'types/database.d.ts');
const rows = files.map(f => [f, countLooseTypes(readFileSync(f, 'utf8'), f)]).filter(([, n]) => n > 0);
rows.sort((a, b) => b[1] - a[1]);
for (const [f, n] of rows) console.log(String(n).padStart(5), f);
console.log(String(rows.reduce((s, [, n]) => s + n, 0)).padStart(5), 'total');
