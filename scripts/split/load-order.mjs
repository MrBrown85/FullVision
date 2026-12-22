#!/usr/bin/env node
// @ts-check
// Is every name ready when it is reached, as a module and the files cut from it load?
//
//   node scripts/split/load-order.mjs shared/data.ts
//
// The files cut from a module load just before it, in the order they were cut (scripts/split/cut-module.mjs). A file
// reads an earlier file's names by import, and a later file's from the global table, which that file fills with its
// bridge: its last statement, or wherever the bridge stands in the module. So a statement that runs as its file loads
// may reach a name only in a file that has finished loading, or in its own file once the bridge for that name has
// run. This follows every such statement through every function it could call, in whichever file, and lists each
// name reached too soon. It errs on the careful side: a function counts as called wherever it is named, and so does
// one held in a variable. `window.X` is not followed: it gives undefined, not an error, and the code that reads it
// checks for that.
//
// It also lists each variable that one file sets again after declaring it and another reads from the global table
// through a plain bridge line. That line copies the value once, so the reader would keep the first one: such a name
// needs a getter (scripts/modules/rules.mjs, SHARED_VARIABLES). And each variable one file sets on the global table
// that its own file bridges without a setter: the set would never reach the variable.
//
// The lists it reads the order from: scripts/split/cut-module.mjs, LISTS.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describeModule } from './module-map.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const LISTS = ['teacher/entry.js', 'teacher-mobile/entry.js', 'data-api/layer.ts', 'scripts/eval/app.mjs'];
const MARK = name => `Moved from ${name} with scripts/split/cut-module.mjs`;

/** The files cut from `rel`, in the order `teacher/entry.js` loads them, then `rel`; and what the lists disagree on. */
export function loadOrderOf(rel, root = ROOT) {
  const dir = path.dirname(rel);
  const parts = fs.readdirSync(path.join(root, dir)).filter(
    f =>
      /\.ts$/.test(f) &&
      fs
        .readFileSync(path.join(root, dir, f), 'utf8')
        .slice(0, 600)
        .includes(MARK(rel)),
  );
  const problems = [];
  const sequence = list => {
    const text = fs.readFileSync(path.join(root, list), 'utf8');
    // A list names a file on a line of its own: `import '../shared/x.ts';` or `'shared/x.ts',`.
    const line = f => text.search(new RegExp(`^(import '[^']*/|  '${dir}/)${f.replace('.', '\\.')}'[;,]$`, 'm'));
    const names = [...parts, path.basename(rel)];
    for (const f of names) if (line(f) < 0) problems.push(`${list} does not list ${f}`);
    return names.filter(f => line(f) >= 0).sort((a, b) => line(a) - line(b));
  };
  const order = sequence(LISTS[0]);
  for (const list of LISTS.slice(1))
    if (sequence(list).join(' ') !== order.join(' ')) problems.push(`${list} loads these files in another order`);
  if (order.at(-1) !== path.basename(rel)) problems.push(`${rel} does not load last`);
  return { files: order.map(f => path.join(dir, f)), problems };
}

/**
 * Each name a statement reaches, as its file loads, before the name is ready; and each changing variable another
 * file reads as a one-time copy. `files` are in load order.
 */
export function checkLoadOrder(files, root = ROOT) {
  const mods = files.map((rel, at) => {
    const m = describeModule(path.join(root, rel), { withUsers: false });
    const byName = new Map(m.statements.flatMap(s => s.names.map(n => [n, s])));
    const bridgedAt = new Map();
    m.statements.forEach((s, i) => {
      if (s.kind === 'bridge') for (const n of s.reads) if (!bridgedAt.has(n)) bridgedAt.set(n, i);
    });
    return { rel, at, m, byName, bridgedAt };
  });
  const byFile = new Map(mods.map(M => [path.basename(M.rel).replace(/\.ts$/, ''), M]));
  const source = (M, n) => byFile.get(path.basename(M.m.imported[n] || '').replace(/\.ts$/, ''));
  const bridger = new Map();
  for (const M of mods) for (const n of M.bridgedAt.keys()) bridger.set(n, M);
  const problems = new Set();
  const home = new Map();
  for (const M of mods) for (const n of M.byName.keys()) home.set(n, M);
  for (const M of mods)
    for (const s of M.m.statements)
      for (const n of s.globals) {
        const H = home.get(n);
        if (H && H !== M && H.m.assigned.includes(n) && !H.m.settable.includes(n))
          problems.add(
            `${M.rel} reads ${n} from the global table, but ${H.rel} sets it again and bridges it without a getter`,
          );
        if (H && H !== M && s.globalsSet.includes(n) && !H.m.settable.includes(n))
          problems.add(`${M.rel} sets ${n} on the global table, but ${H.rel} bridges it without a setter`);
      }
  for (const F of mods)
    F.m.statements.forEach((s, i) => {
      if (s.kind === 'import' || s.kind === 'bridge' || s.kind === 'function') return;
      const seen = new Set();
      const where = trail => `${F.rel} line ${s.codeFrom}${trail.length ? ', through ' + trail.join(' → ') : ''}`;
      const step = (M, n, trail) => {
        if (seen.has(`${M.rel} ${n}`)) return;
        seen.add(`${M.rel} ${n}`);
        const st = M.byName.get(n);
        if (st) reach(M, st, false, [...trail, n]);
      };
      const reach = (M, st, loading, trail) => {
        for (const n of loading ? st.atLoad : [...st.reads, ...st.writes, ...st.changes]) step(M, n, trail);
        for (const n of loading ? st.importsAtLoad : st.imports) {
          const G = source(M, n);
          if (!G) continue;
          if (G.at >= F.at) problems.add(`${where(trail)}: imports ${n} from ${G.rel}, which has not loaded`);
          step(G, n, trail);
        }
        for (const n of loading ? st.globalsAtLoad : st.globals) {
          const H = bridger.get(n);
          if (!H) continue;
          const ready = H.at < F.at || (H === F && F.bridgedAt.get(n) < i);
          if (!ready) problems.add(`${where(trail)}: reads ${n} before ${H.rel} has put it on the global table`);
          step(H, n, trail);
        }
      };
      reach(F, s, true, []);
    });
  return [...problems];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { files, problems } = loadOrderOf(process.argv[2]);
  const all = [...problems, ...checkLoadOrder(files)];
  console.log(all.length ? all.join('\n') : `Ready in time: ${files.length} files, in the order they load.`);
  process.exit(all.length ? 1 : 0);
}
