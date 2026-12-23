#!/usr/bin/env node
// scripts/split/module-map.mjs — the facts a split of a module is planned from (docs/plans/data-split-map.md).
//
//   node scripts/split/module-map.mjs shared/data.ts                 a summary
//   node scripts/split/module-map.mjs shared/data.ts --json          everything, as JSON
//   node scripts/split/module-map.mjs shared/data.ts --parts FILE    check a plan: FILE is { "part": ["name", …] }
//   node scripts/split/module-map.mjs shared/data.ts --at REF …      read the module as it was at a commit
//                                                                    ("~some text" places the statement with no
//                                                                    name that holds that text)
//
// For every top-level statement of the file: its lines, the names it declares, which of the file's other names it
// reads, assigns or changes in place, and what it reads from its imports and from the global table. For every name:
// each app file that imports it, and each that reads it as a global (bare, or on window). scripts/split/map.mjs
// does this for a classic script; this one reads a module, with its types blanked (scripts/source-code.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';
import { analyze as scopes } from 'eslint-scope';
import { codeOf, isCodeFile } from '../source-code.mjs';

const MUTATORS = new Set([
  'push',
  'pop',
  'shift',
  'unshift',
  'splice',
  'sort',
  'reverse',
  'fill',
  'set',
  'add',
  'delete',
  'clear',
]);
const APP_DIRS = /^(shared|teacher|teacher-mobile|s|data-api|app|features|ui)\//;

function parse(rel, text) {
  return acorn.parse(codeOf(rel, text), { ecmaVersion: 'latest', sourceType: 'module', ranges: true, locations: true });
}

function setParents(node, parent) {
  if (!node || typeof node.type !== 'string') return;
  node.parent = parent;
  for (const key of Object.keys(node)) {
    if (key === 'parent' || key === 'loc' || key === 'range') continue;
    const v = node[key];
    if (Array.isArray(v)) v.forEach(c => setParents(c, node));
    else if (v && typeof v.type === 'string') setParents(v, node);
  }
}

/* `x.a = …`, `x[k]++`, `delete x.a`, `x.list.push(…)`: x is changed in place. */
function changedInPlace(id) {
  let n = id;
  while (n.parent && n.parent.type === 'MemberExpression' && n.parent.object === n) {
    const m = n.parent;
    const p = m.parent;
    if (!p) break;
    if (p.type === 'AssignmentExpression' && p.left === m) return true;
    if (p.type === 'UpdateExpression' && p.argument === m) return true;
    if (p.type === 'UnaryExpression' && p.operator === 'delete' && p.argument === m) return true;
    if (p.type === 'CallExpression' && p.callee === m && !m.computed && MUTATORS.has(m.property.name)) return true;
    n = m;
  }
  return false;
}

/* Does this run when something calls it, not as the file loads? */
function insideFunction(node) {
  for (let n = node.parent; n; n = n.parent) if (/Function/.test(n.type)) return true;
  return false;
}

const namesOf = pattern => {
  const out = [];
  const visit = p => {
    if (!p) return;
    if (p.type === 'Identifier') out.push(p.name);
    else if (p.type === 'ObjectPattern') p.properties.forEach(q => visit(q.value || q.argument));
    else if (p.type === 'ArrayPattern') p.elements.forEach(visit);
    else if (p.type === 'AssignmentPattern') visit(p.left);
    else if (p.type === 'RestElement') visit(p.argument);
  };
  visit(pattern);
  return out;
};

function declared(st) {
  const d = st.type === 'ExportNamedDeclaration' && st.declaration ? st.declaration : st;
  // A function declaration is ready before any file's code runs; a variable is not, whatever it holds.
  if (d.type === 'FunctionDeclaration') return { kind: 'function', names: [d.id.name] };
  if (d.type === 'ClassDeclaration') return { kind: 'class', names: [d.id.name] };
  if (d.type === 'VariableDeclaration') return { kind: d.kind, names: d.declarations.flatMap(x => namesOf(x.id)) };
  if (isBridge(st)) return { kind: 'bridge', names: [] };
  return { kind: st.type === 'ImportDeclaration' ? 'import' : 'statement', names: [] };
}

/* `window.X = X;`, `Object.assign(window, { … })`, `Object.defineProperties(window, { … })`: the file's names put
   on the global table. They need every part and belong to none. */
function isBridge(st) {
  const e = st.type === 'ExpressionStatement' ? st.expression : null;
  if (!e) return false;
  if (e.type === 'AssignmentExpression')
    return (
      e.left.type === 'MemberExpression' &&
      e.left.object.type === 'Identifier' &&
      e.left.object.name === 'window' &&
      e.right.type === 'Identifier' &&
      e.left.property.name === e.right.name
    );
  if (e.type !== 'CallExpression' || e.callee.type !== 'MemberExpression' || e.callee.object.name !== 'Object')
    return false;
  return /^(assign|defineProperties)$/.test(e.callee.property.name) && e.arguments[0]?.name === 'window';
}

export function analyzeModule(rel, text = fs.readFileSync(rel, 'utf8')) {
  const ast = parse(rel, text);
  setParents(ast, null);
  const lines = text.split('\n');
  const statements = [];
  let prevEnd = 0;
  for (const st of ast.body) {
    const d = declared(st);
    // A statement owns the comment and blank lines above it.
    statements.push({
      i: statements.length,
      from: prevEnd + 1,
      to: st.loc.end.line,
      codeFrom: st.loc.start.line,
      exported: st.type === 'ExportNamedDeclaration',
      ...d,
      reads: new Set(),
      writes: new Set(),
      changes: new Set(),
      imports: new Set(),
      globals: new Set(),
      globalsSet: new Set(),
      atLoad: new Set(),
      importsAtLoad: new Set(),
      globalsAtLoad: new Set(),
      typeofs: new Set(),
      start: st.start,
      end: st.end,
    });
    prevEnd = st.loc.end.line;
  }
  const at = pos => statements.find(s => pos >= s.start && pos < s.end);
  const owner = new Map();
  for (const s of statements) for (const n of s.names) owner.set(n, s.i);
  const imported = new Map();
  for (const st of ast.body)
    if (st.type === 'ImportDeclaration') for (const sp of st.specifiers) imported.set(sp.local.name, st.source.value);

  const sm = scopes(ast, { ecmaVersion: 2022, sourceType: 'module' });
  const moduleScope = sm.globalScope.childScopes[0];
  for (const v of moduleScope.variables) {
    for (const ref of v.references) {
      const s = at(ref.identifier.start);
      if (!s) continue;
      if (imported.has(v.name)) {
        s.imports.add(v.name);
        if (!insideFunction(ref.identifier)) s.importsAtLoad.add(v.name);
        continue;
      }
      if (!owner.has(v.name) || owner.get(v.name) === s.i) continue;
      if (!insideFunction(ref.identifier)) s.atLoad.add(v.name);
      if (ref.isWrite() && !ref.init) s.writes.add(v.name);
      else if (changedInPlace(ref.identifier)) s.changes.add(v.name);
      else s.reads.add(v.name);
    }
  }
  for (const ref of sm.globalScope.through) {
    const s = at(ref.identifier.start);
    if (!s) continue;
    s.globals.add(ref.identifier.name);
    if (ref.isWrite()) s.globalsSet.add(ref.identifier.name);
    if (!insideFunction(ref.identifier)) s.globalsAtLoad.add(ref.identifier.name);
  }
  // `window.X` where X is one of the file's own names reads it too (the file adds to window.v2 as it loads).
  walk.simple(ast, {
    MemberExpression(m) {
      if (m.object.type !== 'Identifier' || m.object.name !== 'window' || m.computed) return;
      const s = at(m.start);
      const name = m.property.name;
      if (!s || !owner.has(name) || owner.get(name) === s.i || s.kind === 'bridge') return;
      if (m.parent.type === 'AssignmentExpression' && m.parent.left === m) return s.writes.add(name);
      if (!insideFunction(m)) s.atLoad.add(name);
      (changedInPlace(m) ? s.changes : s.reads).add(name);
    },
  });
  // `typeof X` of one of the file's own names: moved apart from X it becomes a check for another file's name, which
  // the debt count does not let rise (scripts/debt-counts.mjs, loadChecks).
  walk.simple(ast, {
    UnaryExpression(u) {
      if (u.operator !== 'typeof' || u.argument.type !== 'Identifier') return;
      const s = at(u.start);
      if (s && owner.has(u.argument.name) && owner.get(u.argument.name) !== s.i) s.typeofs.add(u.argument.name);
    },
  });
  // Which names are assigned anywhere after their declaration (a module can hand out a live `let`, but only it can set it).
  const assigned = new Set();
  for (const v of moduleScope.variables) if (v.references.some(r => r.isWrite() && !r.init)) assigned.add(v.name);
  // Banner comments: the file's own sections.
  const banners = [];
  lines.forEach((l, i) => {
    const m = /^\/\*\s*[─═]{2,}\s*(.*?)\s*[─═]*\s*(\*\/)?$/.exec(l);
    if (m && m[1]) banners.push({ line: i + 1, title: m[1] });
    else if (/^\/\*\s*═{6,}\s*$/.test(l) && lines[i + 1] && !/═{6,}/.test(lines[i + 1]))
      banners.push({ line: i + 1, title: lines[i + 1].trim() });
  });
  // Names with a getter and setter on the global table: another file may set them, by the bare name.
  const settable = new Set();
  for (const st of ast.body) {
    const e = st.type === 'ExpressionStatement' ? st.expression : null;
    if (!e || e.type !== 'CallExpression' || e.callee.property?.name !== 'defineProperties') continue;
    if (e.arguments[0]?.name !== 'window' || e.arguments[1]?.type !== 'ObjectExpression') continue;
    for (const prop of e.arguments[1].properties) settable.add(prop.key.name ?? prop.key.value);
  }
  return { rel, text, lineCount: lines.length, statements, owner, imported, assigned, settable, banners };
}

/* Every app file's use of the module's names: through an import, or as a global. */
export function usersOf(rel, names) {
  const files = execFileSync('git', ['ls-files'], { encoding: 'utf8', maxBuffer: 1 << 26 })
    .split('\n')
    .filter(f => APP_DIRS.test(f) && isCodeFile(f) && f !== rel);
  const users = new Map([...names].map(n => [n, { imports: new Set(), globals: new Set(), sets: new Set() }]));
  const skipped = [];
  for (const f of files) {
    const text = fs.readFileSync(f, 'utf8');
    let ast;
    try {
      ast = parse(f, text);
    } catch {
      skipped.push(f);
      continue;
    }
    setParents(ast, null);
    for (const st of ast.body) {
      if (st.type !== 'ImportDeclaration' && !(st.type === 'ExportNamedDeclaration' && st.source)) continue;
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(f), st.source.value));
      if (target !== rel) continue;
      for (const sp of st.specifiers || []) {
        const name = sp.imported ? sp.imported.name : sp.local.name;
        if (users.has(name)) users.get(name).imports.add(f);
      }
    }
    let sm;
    try {
      sm = scopes(ast, { ecmaVersion: 2022, sourceType: 'module' });
    } catch {
      skipped.push(f);
      continue;
    }
    for (const ref of sm.globalScope.through) {
      const u = users.get(ref.identifier.name);
      if (!u) continue;
      (ref.isWrite() ? u.sets : u.globals).add(f);
    }
    walk.simple(ast, {
      MemberExpression(m) {
        if (m.object.type !== 'Identifier' || !/^(window|globalThis|self)$/.test(m.object.name)) return;
        const name = m.computed ? (m.property.type === 'Literal' ? m.property.value : null) : m.property.name;
        const u = users.get(name);
        if (!u) return;
        const set = m.parent && m.parent.type === 'AssignmentExpression' && m.parent.left === m;
        (set ? u.sets : u.globals).add(f);
      },
    });
  }
  return { users, skipped, fileCount: files.length };
}

const area = f => f.split('/')[0];
const list = set => [...set].sort();

/** Everything the script knows about the module, as plain data. `withUsers: false` skips reading every other app file; `text` is the module's text when it is not the file's. */
export function describeModule(rel, { withUsers = true, text } = {}) {
  const a = analyzeModule(rel, text);
  const { users, skipped, fileCount } = withUsers
    ? usersOf(rel, new Set(a.owner.keys()))
    : { users: new Map(), skipped: [], fileCount: 0 };
  return {
    file: rel,
    lines: a.lineCount,
    fileCount,
    banners: a.banners,
    statements: a.statements.map(s => ({
      from: s.from,
      to: s.to,
      codeFrom: s.codeFrom,
      kind: s.kind,
      exported: s.exported,
      names: s.names,
      reads: list(s.reads),
      writes: list(s.writes),
      changes: list(s.changes),
      imports: list(s.imports),
      globals: list(s.globals),
      globalsSet: list(s.globalsSet),
      atLoad: list(s.atLoad),
      importsAtLoad: list(s.importsAtLoad),
      globalsAtLoad: list(s.globalsAtLoad),
      typeofs: list(s.typeofs),
      text: s.names.length || s.kind === 'import' ? '' : a.text.slice(s.start, s.end),
    })),
    assigned: list(a.assigned).filter(n => a.owner.has(n)),
    settable: list(a.settable),
    imported: Object.fromEntries(a.imported),
    users: Object.fromEntries(
      [...users].map(([n, u]) => [n, { imports: list(u.imports), globals: list(u.globals), sets: list(u.sets) }]),
    ),
    skipped,
  };
}

/* The names a statement reads as the file loads: those it names outside a function, and those read by any function
   it could call then, and by the functions those could call. In one file a function declaration is ready before any
   code runs; from a file that loads later it is not, so functions count as well as variables. More than is really
   read (not every function named is called), never less. */
export function ranAtLoad(s, byName) {
  const seen = new Set();
  const visit = names => {
    for (const n of names) {
      if (seen.has(n) || !byName.has(n)) continue;
      seen.add(n);
      const st = byName.get(n);
      if (st.kind === 'function') visit([...st.reads, ...st.writes, ...st.changes]);
    }
  };
  visit(s.atLoad);
  return seen;
}

/* A named statement is in its name's part. A statement with no name (a listener added as the file loads) is placed
   by a "~text" line of the plan, else goes with the first of the file's names it sets, changes or reads, else with
   the statement above it. */
function partFor(s, partOf, last) {
  if (s.kind === 'bridge') return BRIDGES;
  if (s.names.length) return partOf.get(s.names[0]) || '(no part)';
  for (const [key, part] of partOf) if (key[0] === '~' && s.text.includes(key.slice(1))) return part;
  const first = [...s.writes, ...s.changes, ...s.reads].find(n => partOf.has(n));
  return first ? partOf.get(first) : last;
}

export const BRIDGES = '(bridges)';
const FILE_LIMIT = 400; // scripts/size-limits.mjs: a new file's limit

/** The part each statement of the module goes to under the plan, in the statements' order ('' for an import). */
export function placeStatements(module, plan) {
  const partOf = new Map(Object.entries(plan).flatMap(([part, names]) => names.map(n => [n, part])));
  let last = '(top)';
  return module.statements.map(s => (s.kind === 'import' ? '' : (last = partFor(s, partOf, last))));
}

/* Parts in dependency order. Parts that need each other, directly or through others, are one group. */
function layers(need, parts) {
  const reach = new Map(parts.map(p => [p, new Set(Object.keys(need[p] || {}).filter(o => parts.includes(o)))]));
  let grew = true;
  while (grew) {
    grew = false;
    for (const set of reach.values())
      for (const o of [...set])
        for (const x of reach.get(o) || [])
          if (!set.has(x)) {
            set.add(x);
            grew = true;
          }
  }
  const group = p =>
    parts
      .filter(o => o === p || (reach.get(p).has(o) && reach.get(o).has(p)))
      .sort()
      .join(' + ');
  const groups = new Map();
  for (const p of parts) (groups.get(group(p)) || groups.set(group(p), new Set()).get(group(p))).add(p);
  const done = new Set();
  const out = [];
  while (done.size < groups.size) {
    const ready = [...groups.keys()].filter(
      g =>
        !done.has(g) &&
        [...groups.get(g)].every(p => [...reach.get(p)].every(o => groups.get(g).has(o) || done.has(group(o)))),
    );
    if (!ready.length) break;
    ready.forEach(g => done.add(g));
    out.push(ready);
  }
  return out;
}

/**
 * A plan checked against the module: { "part": ["name", "~text of a statement with no name", …] }. The part named
 * as the module itself is what stays. Returns each part's size, what each needs from the others, the pairs that need
 * each other, the changing variables one part sets and another holds, what must load first, and the problems: a
 * name in no part or in two, a new file over the limit, a variable another part sets that has no setter on the
 * global table (the moved text could not set it), a statement that reaches, as its file loads, a name in a file
 * that has not finished loading (the plan's order is the load order), and a `typeof` check that a move would turn into a check for another
 * file's name.
 */
export function checkPlan(module, plan) {
  const partOf = new Map();
  const problems = [];
  for (const [part, names] of Object.entries(plan))
    for (const n of names) {
      if (partOf.has(n)) problems.push(`${n} is in ${partOf.get(n)} and ${part}`);
      partOf.set(n, part);
    }
  const known = new Set(module.statements.flatMap(s => s.names));
  for (const n of partOf.keys()) {
    if (n[0] !== '~' && !known.has(n)) problems.push(`${n} is not a name of the file`);
    if (n[0] === '~' && !module.statements.some(s => s.text.includes(n.slice(1))))
      problems.push(`no statement holds "${n.slice(1)}"`);
  }
  for (const n of known) if (!partOf.has(n)) problems.push(`${n} is in no part`);
  const byName = new Map();
  for (const st of module.statements) for (const n of st.names) byName.set(n, st);
  const sizes = {};
  const need = {};
  const early = {};
  const setElsewhere = {};
  const loose = [];
  const placed = placeStatements(module, plan);
  for (const s of module.statements) {
    if (s.kind === 'import') continue;
    const part = placed[module.statements.indexOf(s)];
    sizes[part] = (sizes[part] || 0) + s.to - s.from + 1;
    if (s.kind === 'bridge') continue;
    if (!s.names.length) loose.push({ from: s.from, to: s.to, part });
    for (const n of ranAtLoad(s, byName)) {
      const other = partOf.get(n);
      if (other && other !== part) ((early[part] ??= {})[other] ??= new Set()).add(n);
    }
    for (const n of [...s.reads, ...s.writes, ...s.changes]) {
      const other = partOf.get(n);
      if (other && other !== part) ((need[part] ??= {})[other] ??= new Set()).add(n);
    }
    for (const n of s.writes) {
      const other = partOf.get(n);
      if (other && other !== part) (setElsewhere[n] ??= { home: other, by: new Set() }).by.add(part);
    }
    for (const n of s.typeofs)
      if (partOf.get(n) && partOf.get(n) !== part)
        problems.push(`${part} checks typeof ${n}, which is in ${partOf.get(n)}: apart, that is one more load check`);
  }
  const own = module.file.split('/').pop();
  for (const [part, lines] of Object.entries(sizes))
    if (part !== own && part !== BRIDGES && lines > FILE_LIMIT) problems.push(`${part} would have ${lines} lines`);
  const settable = new Set(module.settable);
  for (const [n, v] of Object.entries(setElsewhere))
    if (!settable.has(n)) problems.push(`${n} (${v.home}) is set by ${list(v.by).join(', ')} and has no setter`);
  // The plan's order is the order the new files load in, the module last. A file reads an earlier file's names by
  // import and a later file's from the global table, which a file fills with its bridge: the last statement of a new
  // file, and wherever it stands in the module. So as a statement runs at load, every name it reaches in another
  // file, itself or through the functions it could call, must be ready: in a file listed before the statement's own,
  // or, reached back from another file, in its own file with the bridge for that name already run.
  const order = Object.keys(plan).filter(p => p !== own);
  const loads = p => (p === own ? order.length : order.indexOf(p));
  const early2 = new Set();
  const bridgedSoFar = new Set();
  module.statements.forEach((s, i) => {
    if (s.kind === 'bridge' && placed[i] === own) for (const n of s.reads) bridgedSoFar.add(n);
    if (s.kind === 'import' || s.kind === 'bridge' || !s.atLoad.length) return;
    const home = placed[i];
    const seen = new Set();
    const visit = (names, via) => {
      for (const n of names) {
        const p = partOf.get(n);
        if (!p || seen.has(`${n} ${via}`)) continue;
        seen.add(`${n} ${via}`);
        const ready = p === via || loads(p) < loads(home) || (p === home && home === own && bridgedSoFar.has(n));
        if (!ready)
          early2.add(`${home} (line ${s.codeFrom}) reaches ${n} (${p}) from ${via} as it loads, before ${n} is ready`);
        const st = byName.get(n);
        if (st.kind === 'function') visit([...st.reads, ...st.writes, ...st.changes], p);
      }
    };
    visit(s.atLoad, home);
  });
  problems.push(...early2);
  const circles = [];
  for (const p of Object.keys(need))
    for (const o of Object.keys(need[p])) if (p < o && need[o] && need[o][p]) circles.push([p, o]);
  const parts = Object.keys(sizes).filter(p => p !== BRIDGES);
  return { sizes, need, circles, setElsewhere, early, loose, loadOrder: layers(early, parts), problems };
}

function printPlan(r) {
  console.log('PARTS');
  for (const [p, lines] of Object.entries(r.sizes).sort((x, y) => y[1] - x[1]))
    console.log(`  ${p.padEnd(32)} ${String(lines).padStart(5)} lines`);
  console.log('\nWHAT EACH PART NEEDS FROM THE OTHERS');
  for (const [p, others] of Object.entries(r.need))
    for (const [o, names] of Object.entries(others))
      console.log(`  ${p} -> ${o} (${names.size}): ${list(names).join(', ')}`);
  console.log('\nPAIRS THAT NEED EACH OTHER');
  for (const [p, o] of r.circles)
    console.log(`  ${p} <-> ${o}: ${r.need[p][o].size} one way, ${r.need[o][p].size} the other`);
  console.log('\nCHANGING VARIABLES SET FROM ANOTHER PART (through their setter on the global table)');
  for (const [n, v] of Object.entries(r.setElsewhere))
    console.log(`  ${n} (${v.home}) set by ${list(v.by).join(', ')}`);
  console.log('\nREAD AS THE FILE LOADS (the other part must load first; more than is really read, never less)');
  for (const [p, others] of Object.entries(r.early))
    for (const [o, names] of Object.entries(others)) console.log(`  ${p} after ${o}: ${list(names).join(', ')}`);
  console.log('\nLOAD ORDER (each line can load once the lines above it have)');
  r.loadOrder.forEach((l, i) => console.log(`  ${i + 1}. ${l.join(', ')}`));
  console.log('\nSTATEMENTS WITH NO NAME, AND THE PART EACH GOES WITH');
  for (const l of r.loose) console.log(`  lines ${l.from}-${l.to} -> ${l.part}`);
  console.log(r.problems.length ? '\nPROBLEMS\n  ' + r.problems.join('\n  ') : '\nNo problems.');
}

function main() {
  const args = process.argv.slice(2);
  const rel = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--parts' && args[i - 1] !== '--at');
  if (!rel) {
    console.error('usage: node scripts/split/module-map.mjs <module> [--json] [--parts FILE]');
    process.exit(2);
  }
  const atRef = args.indexOf('--at');
  const text =
    atRef >= 0
      ? execFileSync('git', ['show', `${args[atRef + 1]}:${rel}`], { encoding: 'utf8', maxBuffer: 1 << 26 })
      : undefined;
  const module = describeModule(rel, { text });
  const partsAt = args.indexOf('--parts');
  if (partsAt >= 0) {
    const report = checkPlan(module, JSON.parse(fs.readFileSync(args[partsAt + 1], 'utf8')));
    printPlan(report);
    process.exitCode = report.problems.length ? 1 : 0;
    return;
  }
  if (args.includes('--json')) return console.log(JSON.stringify(module, null, 1));
  const byArea = {};
  for (const u of Object.values(module.users))
    for (const f of new Set([...u.imports, ...u.globals, ...u.sets])) (byArea[area(f)] ??= new Set()).add(f);
  const named = module.statements.reduce((n, s) => n + s.names.length, 0);
  console.log(`${rel}: ${module.lines} lines, ${module.statements.length} top-level statements, ${named} names`);
  console.log(`names set again after they are declared: ${module.assigned.length}`);
  console.log(`app files read: ${module.fileCount} (${module.skipped.length} not parsed)`);
  for (const [k, v] of Object.entries(byArea)) console.log(`  ${k}: ${v.size} files use a name of it`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) main();
