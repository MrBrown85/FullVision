#!/usr/bin/env node
// scripts/split/cut-module.mjs — moves one part of a module to a new file, as text, and proves a split
// (docs/plans/data-split-map.md, "How a Move Is Done").
//
//   node scripts/split/cut-module.mjs shared/data.ts --plan PLAN.json --part data-state.ts --about "What it holds."
//   node scripts/split/cut-module.mjs --prove REF
//
// A cut takes the part's statements out of the module, each with the comments and types above it, and writes them to
// the new file in the same order. Nothing else about them changes: a declaration another file now needs gains
// `export`, and that is all.
//   - The new file imports what its statements used through the module's imports. A name still in the module is read
//     as a global, never imported: the new file loads first, and an import back would run the module before it. So a
//     name the part needs from what is left must be on the global table, and not read as the new file loads, or the
//     cut refuses.
//   - The module imports the moved names it still reads. A name with a getter and setter on the global table is never
//     imported (scripts/modules/rules.mjs): it is read and set by its bare name, as before.
//   - Each moved name's line of the bridge, and its line in the global type declarations, moves with it.
//   - Every other file's import of a moved name, and every `import('…').Name` of one, points at the new file.
//   - The lists that name the module, and docs/ARCHITECTURE.md, gain the new file, right before it.
//   - The part comes off the plan.
// Run prettier and `node scripts/size-limits.mjs --update` after it (the cut prints the line).
//
// The proof reads every app file that differs from REF (from where the branch left it). Every top-level statement,
// bridged name and getter-and-setter those files held at REF is in them now, as many times, node for node, with nothing
// new, and the statements of each file keep their order. Imports and `export` are not compared: the type check and
// the lint hold those. CI runs it on a pull request whose title starts with "Split:".
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as acorn from 'acorn';
import { codeOf } from '../source-code.mjs';
import { BRIDGES, describeModule, placeStatements, ranAtLoad } from './module-map.mjs';

const LISTS = [
  'teacher/entry.js',
  'teacher-mobile/entry.js',
  'data-api/layer.ts',
  'scripts/eval/app.mjs',
  'scripts/lint-ratchet.mjs',
];
const BRIDGE_NOTE = '// The bridge: the classic files read these as globals until each imports them.';
const SETTER_NOTE =
  '// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on\n' +
  "// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).";
const TYPE_IMPORT = /^import type \{([^}]*)\} from '([^']+)';\n/gm;
const TYPE_DECLARED = /^(export )?(?:interface|type) ([A-Za-z_]\w*)/gm;

function parsed(rel, text) {
  const code = codeOf(rel, text);
  if (code.length !== text.length) throw new Error(`${rel}: blanking its types moved its text`);
  return { rel, text, code, ast: acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'module' }) };
}

/* `Object.assign(window, { … })` is 'assign'; `Object.defineProperties(window, { … })` is 'defineProperties'. */
function aggregate(st) {
  const e = st.type === 'ExpressionStatement' ? st.expression : null;
  if (!e || e.type !== 'CallExpression' || e.callee.type !== 'MemberExpression') return null;
  if (e.callee.object.name !== 'Object' || e.arguments[0]?.name !== 'window') return null;
  const kind = e.callee.property.name;
  return (kind === 'assign' || kind === 'defineProperties') && e.arguments[1]?.type === 'ObjectExpression'
    ? kind
    : null;
}

const withComma = entry => (/,[ \t]*(\/\/[^\n]*)?$/.test(entry) ? entry : entry + ',');

/* The entries of a bridge statement, each with the comment above it and its comma. */
function entries(text, st) {
  const object = st.expression.arguments[1];
  let from = object.start + 1;
  return object.properties.map(p => {
    let to = p.end;
    const tail = /^[ \t]*,?(?:[ \t]*\/\/[^\n]*)?/.exec(text.slice(to));
    to += tail[0].length;
    const entry = { name: p.key.name ?? p.key.value, from, to, text: withComma(text.slice(from, to).trim()), node: p };
    from = to;
    return entry;
  });
}

const lineStarts = text => {
  const at = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') at.push(i + 1);
  return at;
};

/* Names of `names` the text of [from, to) uses where only the type check reads it. */
function typeUses(file, from, to, names) {
  const used = new Set();
  const lines = [...file.text.matchAll(TYPE_IMPORT)].map(m => [m.index, m.index + m[0].length]);
  for (const name of names) {
    const re = new RegExp(`\\b${name}\\b`, 'g');
    re.lastIndex = from;
    for (let m; (m = re.exec(file.text)) && m.index < to;) {
      if (file.code[m.index] !== ' ') continue; // code or a comment, not a type
      if (lines.some(([a, b]) => m.index >= a && m.index < b)) continue; // the import itself
      if (/['"]\)\.$/.test(file.text.slice(m.index - 3, m.index))) continue; // import('…').Name says its own file
      used.add(name);
      break;
    }
  }
  return used;
}

/* The types a file declares at its top level: name -> { exported, at }. */
function typesDeclared(file) {
  const out = new Map();
  for (const m of file.text.matchAll(TYPE_DECLARED))
    if (file.code[m.index + m[0].length - 1] === ' ') out.set(m[2], { exported: !!m[1], at: m.index });
  return out;
}

const applyEdits = (text, edits) =>
  edits
    .sort((a, b) => b.from - a.from || b.to - a.to)
    .reduce((t, e) => t.slice(0, e.from) + e.text + t.slice(e.to), text);

const importLine = (names, source, type = '') => `import ${type}{ ${[...names].join(', ')} } from '${source}';\n`;

/** What a cut would do to the module's text: the new file, the module after it, and what moved. */
export function planCut({ root, rel, plan, part, about }) {
  const dir = path.posix.dirname(rel);
  const target = `${dir}/${part}`;
  const own = path.posix.basename(rel);
  if (fs.existsSync(path.join(root, target)))
    throw new Error(`${target} is there already: move those by hand, then --prove`);
  let text = fs.readFileSync(path.join(root, rel), 'utf8');
  // Twice at most: the first pass may find declarations that need `export`.
  for (let pass = 0; ; pass++) {
    const r = cutOnce({ root, rel, text, plan, part, own, about });
    if (!r.exportAt.length) return { ...r, target };
    if (pass) throw new Error('a declaration still needs export after it was added');
    text = applyEdits(
      text,
      [...new Set(r.exportAt)].map(at => ({ from: at, to: at, text: 'export ' })),
    );
  }
}

function cutOnce({ root, rel, text, plan, part, own, about }) {
  const module = describeModule(path.join(root, rel), { withUsers: false, text });
  const file = parsed(rel, text);
  const starts = lineStarts(text);
  const span = s => ({ from: starts[s.from - 1], to: s.to < starts.length ? starts[s.to] : text.length });
  const placed = placeStatements(module, plan);
  const owner = new Map();
  module.statements.forEach((s, i) => s.names.forEach(n => owner.set(n, i)));
  // `window.X = X;` goes with X.
  const single = s => (s.kind === 'bridge' ? /^window\.([\w$]+) = \1;?$/.exec(s.text.trim()) : null);
  module.statements.forEach((s, i) => {
    const m = single(s);
    if (m && owner.has(m[1])) placed[i] = placed[owner.get(m[1])];
  });
  const moved = new Set(placed.flatMap((p, i) => (p === part ? [i] : [])));
  if (!moved.size) throw new Error(`the plan gives ${part} no statement of ${rel}`);
  const movedNames = new Set([...moved].flatMap(i => module.statements[i].names));
  const settable = new Set(module.settable);
  const assigns = file.ast.body.filter(st => aggregate(st) === 'assign').flatMap(st => entries(text, st));
  const setters = file.ast.body.filter(st => aggregate(st) === 'defineProperties').flatMap(st => entries(text, st));
  const onTable = new Set([...assigns, ...setters].map(e => e.name));
  module.statements.forEach(s => single(s) && onTable.add(single(s)[1]));

  // What the part needs from what stays, and what stays needs from the part.
  const refused = [];
  const exportAt = [];
  const needExport = i => {
    const s = module.statements[i];
    if (!s.exported) exportAt.push(starts[s.codeFrom - 1]);
  };
  const backImports = new Set();
  module.statements.forEach((s, i) => {
    if (s.kind === 'import' || placed[i] === BRIDGES) return;
    for (const n of new Set([...s.reads, ...s.writes, ...s.changes])) {
      if (moved.has(i) === movedNames.has(n) || settable.has(n)) continue;
      if (moved.has(i)) {
        if (!onTable.has(n)) refused.push(`${part} needs ${n}, which stays and is not on the global table`);
      } else {
        backImports.add(n);
        needExport(owner.get(n));
      }
    }
  });
  const byName = new Map(module.statements.flatMap(s => s.names.map(n => [n, s])));
  for (const i of moved)
    if (module.statements[i].kind !== 'bridge')
      // `window.X = X` names X and calls nothing
      for (const n of ranAtLoad(module.statements[i], byName))
        if (!movedNames.has(n))
          refused.push(`${part} reads ${n} as it loads, and ${n} stays in a file that loads after it`);
  if (refused.length) throw new Error(refused.join('\n'));

  // Types: where each is declared after the cut, and who uses it from another file.
  const ranges = [...moved].map(i => span(module.statements[i]));
  const inMoved = at => ranges.some(r => at >= r.from && at < r.to);
  const declared = typesDeclared(file);
  const typeSource = new Map(); // a type name -> the file it is imported from today
  for (const m of text.matchAll(TYPE_IMPORT))
    for (const n of m[1]
      .split(',')
      .map(x => x.trim())
      .filter(Boolean))
      typeSource.set(n, m[2]);
  const usedBy = (wantMoved, names) => {
    const used = new Set();
    module.statements.forEach((s, i) => {
      if (s.kind === 'import' || moved.has(i) !== wantMoved) return;
      const { from, to } = span(s);
      typeUses(file, from, to, names).forEach(n => used.add(n));
    });
    return used;
  };
  const movedTypes = [...declared.keys()].filter(n => inMoved(declared.get(n).at));
  const stayTypes = [...declared.keys()].filter(n => !inMoved(declared.get(n).at));
  const partUses = usedBy(true, [...stayTypes, ...typeSource.keys()]);
  const restUses = usedBy(false, [...movedTypes, ...typeSource.keys()]);
  for (const n of [...partUses, ...restUses])
    if (declared.has(n) && !declared.get(n).exported) exportAt.push(declared.get(n).at);
  if (exportAt.length) return { exportAt };

  // The new file.
  const typeLines = (uses, here) => {
    const by = new Map();
    for (const n of uses) {
      const source = declared.has(n) ? `./${here === 'part' ? own : part}` : typeSource.get(n);
      (by.get(source) || by.set(source, []).get(source)).push(n);
    }
    return [...by].map(([source, names]) => importLine(names, source, 'type ')).join('');
  };
  const partImports = new Map();
  const restImportUse = new Set();
  module.statements.forEach((s, i) => {
    if (s.kind === 'import') return;
    for (const n of s.imports) {
      if (!moved.has(i)) restImportUse.add(n);
      else
        (
          partImports.get(module.imported[n]) || partImports.set(module.imported[n], new Set()).get(module.imported[n])
        ).add(n);
    }
  });
  const importDecls = file.ast.body.filter(st => st.type === 'ImportDeclaration');
  let head = `// @ts-check\n/* ${part} — ${about}\n   Moved from ${rel} with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */\n`;
  for (const st of importDecls) {
    const names = st.specifiers.filter(sp => partImports.get(st.source.value)?.has(sp.local.name));
    if (names.length)
      head += importLine(
        names.map(sp => text.slice(sp.start, sp.end)),
        st.source.value,
      );
  }
  head += typeLines(partUses, 'part');
  const chunk = i => {
    const { from, to } = span(module.statements[i]);
    return text.slice(from, to).replace(TYPE_IMPORT, '');
  };
  let body = [...moved]
    .sort((a, b) => a - b)
    .map(chunk)
    .join('');
  const mine = list => list.filter(e => movedNames.has(e.name));
  if (mine(assigns).length)
    body += `\n${BRIDGE_NOTE}\nObject.assign(window, {\n${mine(assigns)
      .map(e => e.text)
      .join('\n')}\n});\n`;
  if (mine(setters).length)
    body += `\n${SETTER_NOTE}\nObject.defineProperties(window, {\n${mine(setters)
      .map(e => e.text)
      .join('\n')}\n});\n`;

  // The module after the cut.
  const edits = ranges.map(r => ({ ...r, text: '' }));
  for (const e of [...mine(assigns), ...mine(setters)]) edits.push({ from: e.from, to: e.to, text: '' });
  for (const m of text.matchAll(TYPE_IMPORT))
    if (!inMoved(m.index)) edits.push({ from: m.index, to: m.index + m[0].length, text: '' });
  for (const st of importDecls) {
    const keep = st.specifiers.filter(sp => restImportUse.has(sp.local.name));
    if (keep.length === st.specifiers.length) continue;
    const line = keep.length
      ? importLine(
          keep.map(sp => text.slice(sp.start, sp.end)),
          st.source.value,
        ).trimEnd()
      : '';
    edits.push({ from: st.start, to: keep.length ? st.end : st.end + 1, text: line });
  }
  const lastImport = importDecls.at(-1);
  const insertAt = lastImport ? starts[file.code.slice(0, lastImport.end).split('\n').length] : 0;
  const fresh =
    (backImports.size ? importLine([...backImports].sort(), `./${part}`) : '') + typeLines(restUses, 'rest');
  edits.push({ from: insertAt, to: insertAt, text: fresh });
  return {
    exportAt: [],
    created: head + body,
    rest: applyEdits(text, edits),
    names: movedNames,
    types: new Set(movedTypes),
    bridged: new Set([...mine(assigns), ...mine(setters)].map(e => e.name)),
    atLoad: [...moved].flatMap(i => module.statements[i].globalsAtLoad),
  };
}

const tracked = root =>
  execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 })
    .split('\n')
    .filter(Boolean);

/* Every other file's `import { … } from '<module>'` and `import('<module>').Name` of a moved name: the new file's. */
function repoint(root, files, rel, target, names, changed) {
  const base = path.posix.basename(rel);
  const points = (f, spec) => path.posix.normalize(path.posix.join(path.posix.dirname(f), spec)) === rel;
  const swap = spec => spec.slice(0, spec.length - base.length) + path.posix.basename(target);
  for (const f of files) {
    if (!/\.(js|ts|mjs)$/.test(f) || f === rel || f === target) continue;
    const before = fs.readFileSync(path.join(root, f), 'utf8');
    if (!before.includes(base)) continue;
    let after = before.replace(/import\((['"])([^'"\n]+)\1\)\.([A-Za-z_$][\w$]*)/g, (all, q, spec, name) =>
      points(f, spec) && names.has(name) ? `import(${q}${swap(spec)}${q}).${name}` : all,
    );
    after = after.replace(
      /^(import|export)( type)? \{([^}]*)\} from '([^'\n]+)';\n/gm,
      (all, word, type, list, spec) => {
        if (!points(f, spec)) return all;
        const specs = list
          .split(',')
          .map(x => x.trim())
          .filter(Boolean);
        const isMoved = s =>
          names.has(
            s
              .replace(/^type /, '')
              .split(' as ')[0]
              .trim(),
          );
        const go = specs.filter(isMoved);
        if (!go.length) return all;
        const stay = specs.filter(s => !isMoved(s));
        const line = (list, to) => `${word}${type || ''} { ${list.join(', ')} } from '${to}';\n`;
        return (stay.length ? line(stay, spec) : '') + line(go, swap(spec));
      },
    );
    if (after === before) continue;
    fs.writeFileSync(path.join(root, f), after);
    changed.add(f);
  }
}

/* The global type declarations: each moved name's `declare var` line goes to the new file's own list. */
function moveDeclarations(root, rel, target, bridged, changed) {
  const from = `types/globals/${rel.replace(/\.ts$/, '.d.ts')}`;
  const to = `types/globals/${target.replace(/\.ts$/, '.d.ts')}`;
  if (!fs.existsSync(path.join(root, from))) return;
  const up = '../'.repeat(from.split('/').length - 1);
  const kept = [];
  const gone = [];
  for (const line of fs.readFileSync(path.join(root, from), 'utf8').split('\n')) {
    const m = /^declare var ([\w$]+): typeof import\('[^']+'\)\.([\w$]+);/.exec(line);
    if (m && m[1] === m[2] && bridged.has(m[1]))
      gone.push(line.replace(/import\('[^']+'\)/, `import('${up}${target}')`));
    else kept.push(line);
  }
  if (!gone.length) return;
  const head =
    `// What ${target} sets for other files to use through its bridge, as the type check sees it: the module's own\n` +
    '// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.\n';
  fs.writeFileSync(path.join(root, from), kept.join('\n'));
  fs.mkdirSync(path.dirname(path.join(root, to)), { recursive: true });
  fs.writeFileSync(path.join(root, to), head + gone.join('\n') + '\n');
  changed.add(from).add(to);
}

/* The lists that name the module gain the new file, on the line before it. */
function addToLists(root, rel, target, about, changed) {
  const doc = path.join(root, 'docs/ARCHITECTURE.md');
  if (fs.existsSync(doc)) {
    const lines = fs.readFileSync(doc, 'utf8').split('\n');
    const at = lines.findIndex(l => l.startsWith(`- \`${rel}\`:`));
    if (at >= 0 && !lines.some(l => l.startsWith(`- \`${target}\`:`))) {
      const what = about.replace(/\.$/, '');
      lines.splice(at, 0, `- \`${target}\`: ${what[0].toLowerCase()}${what.slice(1)}`);
      fs.writeFileSync(doc, lines.join('\n'));
      changed.add('docs/ARCHITECTURE.md');
    }
  }
  for (const f of LISTS) {
    const full = path.join(root, f);
    if (!fs.existsSync(full)) continue;
    const lines = fs.readFileSync(full, 'utf8').split('\n');
    const listed = name => l => /^(import '[^']+';|\s*'[^']+',)$/.test(l) && l.includes(`/${name}'`);
    const at = lines.findIndex(listed(path.posix.basename(rel)));
    if (at < 0 || lines.some(listed(path.posix.basename(target)))) continue;
    const name = path.posix.basename(rel);
    lines.splice(at, 0, lines[at].replace(`/${name}'`, `/${path.posix.basename(target)}'`));
    fs.writeFileSync(full, lines.join('\n'));
    changed.add(f);
  }
}

/** Cut `part` out of the module at `rel`. Returns the files it wrote. */
export function cut({ root = process.cwd(), rel, planPath, part, about, files = tracked(root) }) {
  const plan = JSON.parse(fs.readFileSync(path.join(root, planPath), 'utf8'));
  const r = planCut({ root, rel, plan, part, about });
  const changed = new Set([rel, r.target, planPath]);
  fs.writeFileSync(path.join(root, r.target), r.created);
  fs.writeFileSync(path.join(root, rel), r.rest);
  repoint(root, files, rel, r.target, new Set([...r.names, ...r.types]), changed);
  moveDeclarations(root, rel, r.target, r.bridged, changed);
  addToLists(root, rel, r.target, about, changed);
  delete plan[part];
  fs.writeFileSync(path.join(root, planPath), JSON.stringify(plan, null, 2) + '\n');
  return { changed: [...changed], atLoad: [...new Set(r.atLoad)] };
}

/* ── The proof ─────────────────────────────────────────────── */

const canon = node => JSON.stringify(node, (k, v) => (k === 'start' || k === 'end' ? undefined : v));

/* A file's statements, bridged names and getters-and-setters, each as text that is the same for the same node. */
function contents(rel, text) {
  const { ast } = parsed(rel, text);
  const out = [];
  for (const st of ast.body) {
    if (st.type === 'ImportDeclaration' || (st.type === 'ExportNamedDeclaration' && st.source)) continue;
    const kind = aggregate(st);
    if (kind)
      for (const e of entries(text, st)) out.push({ key: `${kind} ${canon(e.node)}`, show: `${kind}: ${e.name}` });
    else {
      const node = st.type === 'ExportNamedDeclaration' && st.declaration ? st.declaration : st;
      out.push({ key: canon(node), show: text.slice(st.start, st.end).split('\n')[0].slice(0, 90), ordered: true });
    }
  }
  return out;
}

/** Why `after` is not `before` with statements moved between files, or [] when it is. Each is { path: text }. */
export function proveSplit(before, after) {
  const problems = [];
  const count = side => {
    const seen = new Map();
    for (const [rel, text] of Object.entries(side))
      for (const c of contents(rel, text)) seen.set(c.key, { n: (seen.get(c.key)?.n || 0) + 1, show: c.show, rel });
    return seen;
  };
  const was = count(before);
  const now = count(after);
  for (const [key, v] of was)
    if ((now.get(key)?.n || 0) !== v.n)
      problems.push(`${v.rel}: was there ${v.n}×, now ${now.get(key)?.n || 0}×: ${v.show}`);
  for (const [key, v] of now) if (!was.has(key)) problems.push(`${v.rel}: new: ${v.show}`);
  // Order: a file's statements that came from one file are in that file's order.
  for (const [rel, text] of Object.entries(after))
    for (const [from, old] of Object.entries(before)) {
      const order = contents(from, old)
        .filter(c => c.ordered)
        .map(c => c.key);
      let at = -1;
      for (const c of contents(rel, text).filter(c => c.ordered)) {
        const next = order.indexOf(c.key, at + 1);
        if (next < 0 && order.includes(c.key)) problems.push(`${rel}: out of ${from}'s order: ${c.show}`);
        if (next >= 0) at = next;
      }
    }
  return problems;
}

const APP_CODE = /^(shared|teacher|teacher-mobile|s|data-api)\/.*(?<!\.d)\.(js|ts)$/;

function proveAgainst(root, ref) {
  const git = args =>
    execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] });
  const base = git(['merge-base', ref, 'HEAD']).trim();
  const names = (git(['diff', '--name-only', base]) + git(['ls-files', '--others', '--exclude-standard'])).split('\n');
  const before = {};
  const after = {};
  for (const f of new Set(names.filter(f => APP_CODE.test(f)))) {
    try {
      before[f] = git(['show', `${base}:${f}`]);
    } catch {
      // new since the base
    }
    if (fs.existsSync(path.join(root, f))) after[f] = fs.readFileSync(path.join(root, f), 'utf8');
  }
  return { problems: proveSplit(before, after), files: Object.keys(after).length };
}

function main() {
  const args = process.argv.slice(2);
  const flag = name => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  if (flag('--prove')) {
    const { problems, files } = proveAgainst(process.cwd(), flag('--prove'));
    console.log(
      problems.length
        ? problems.join('\n')
        : `Proved: ${files} changed app files hold what they held at ${flag('--prove')}.`,
    );
    process.exitCode = problems.length ? 1 : 0;
    return;
  }
  const rel = args[0];
  if (!rel || rel.startsWith('--') || !flag('--plan') || !flag('--part')) {
    console.error(
      'usage: cut-module.mjs <module> --plan PLAN.json --part FILE --about "…"   |   cut-module.mjs --prove REF',
    );
    process.exit(2);
  }
  const r = cut({ rel, planPath: flag('--plan'), part: flag('--part'), about: flag('--about') || '' });
  console.log(`wrote ${r.changed.join(', ')}`);
  if (r.atLoad.length) console.log(`read from other files as the new file loads: ${r.atLoad.join(', ')}`);
  console.log(`next: npx prettier --write ${r.changed.join(' ')} && node scripts/size-limits.mjs --update`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) main();
