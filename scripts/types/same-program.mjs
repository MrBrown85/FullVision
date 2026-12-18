// Proves a types-only change: each changed app .ts file, with its types
// stripped (Node's own stripper, scripts/source-code.mjs), parses to the same
// program as at REF. Positions and comments are ignored; anything else that
// differs (a renamed variable, a moved line, a new check) is named.
//   node scripts/types/same-program.mjs [REF]   (default origin/main)
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import * as acorn from 'acorn';
import { codeOf } from '../source-code.mjs';

const ref = process.argv[2] || 'origin/main';
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28 });
const files = git('diff', '--name-only', ref, '--', 'shared', 'teacher', 'teacher-mobile', 's')
  .split('\n')
  .filter(f => f.endsWith('.ts') && !f.endsWith('.d.ts'));
const drop = new Set(['start', 'end', 'loc', 'range', 'raw']);
const shape = (file, src) =>
  JSON.stringify(acorn.parse(codeOf(file, src), { ecmaVersion: 'latest', sourceType: 'module' }), (k, v) =>
    drop.has(k) ? undefined : v,
  );

const different = [];
for (const f of files) {
  let before;
  try {
    before = git('show', `${ref}:${f}`);
  } catch {
    different.push(`${f} (new file)`);
    continue;
  }
  let now;
  try {
    now = readFileSync(f, 'utf8');
  } catch {
    different.push(`${f} (deleted)`);
    continue;
  }
  if (shape(f, before) !== shape(f, now)) different.push(f);
}
console.log(different.length ? `DIFFERENT: ${different.join(', ')}` : `SAME PROGRAM: ${files.length} files`);
process.exitCode = different.length ? 1 : 0;
