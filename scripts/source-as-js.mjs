// scripts/source-as-js.mjs: turns the app's .ts files in a build folder into .js at their old addresses, for the two
// places that still serve source files as written, where a browser asks for them by name and cannot run a .ts:
// scripts/build.sh (the files it carries for a tab still open on the release before the Vite switch) and
// scripts/build-old.sh. Each file's types are blanked (scripts/source-code.mjs), and every script and page names the
// others by .js. Goes with those two, in slice 6 of docs/plans/vite-plan.md.
//
//   node scripts/source-as-js.mjs dist
import fs from 'node:fs';
import path from 'node:path';
import { codeOf } from './source-code.mjs';

const out = process.argv[2];
if (!out) throw new Error('usage: node scripts/source-as-js.mjs <build folder>');
const walk = dir =>
  fs.readdirSync(path.join(out, dir), { withFileTypes: true }).flatMap(e => {
    const rel = path.join(dir, e.name);
    return e.isDirectory() ? walk(rel) : [rel];
  });
const files = ['shared', 'teacher', 'teacher-mobile', 's'].flatMap(walk);
const typed = files.filter(f => f.endsWith('.ts') && !f.endsWith('.d.ts'));
const names = new Set(typed.map(f => path.basename(f, '.ts')));
for (const f of typed) {
  const js = path.join(out, f.replace(/\.ts$/, '.js'));
  if (fs.existsSync(js)) throw new Error(`${js} is there already`);
  fs.writeFileSync(js, codeOf(f, fs.readFileSync(path.join(out, f), 'utf8')));
  fs.rmSync(path.join(out, f));
}
// a name in quotes, whole ('./data.ts', "/shared/html.ts?v=1") or the end of one built from parts ('.ts')
const NAME = /(['"`]|,\s*|\s)((?:[\w.-]*\/)*)([\w-]*)\.ts(?=['"`?,\s])/g;
const scripts = files.map(f => f.replace(/\.ts$/, '.js')).filter(f => f.endsWith('.js'));
// The Vite build's own pages and worker name the bundle's files, and stay as it wrote them.
const vite = fs.existsSync(path.join(out, '.vite'));
const pages = [...fs.readdirSync(out), ...files].filter(f => f.endsWith('.html') || f === 'sw.js');
for (const f of vite ? scripts : [...scripts, ...pages]) {
  const file = path.join(out, f);
  const text = fs.readFileSync(file, 'utf8');
  const next = text.replace(NAME, (all, before, dir, name) =>
    names.has(name) || (!dir && !name && /['"`]/.test(before)) ? `${before}${dir}${name}.js` : all,
  );
  if (next !== text) fs.writeFileSync(file, next);
}
console.log(`source files served as .js: ${typed.length}`);
