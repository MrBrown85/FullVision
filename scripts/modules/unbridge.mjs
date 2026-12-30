#!/usr/bin/env node
// scripts/modules/unbridge.mjs: takes bridges off (docs/plans/es-modules-plan.md, slice 11), by script and proved.
//
//   node scripts/modules/unbridge.mjs --unread [--only GLOB]… [--not GLOB]… [--dry | --prove REF]
//   node scripts/modules/unbridge.mjs --load-time --dry
//
// --unread: a module's bridge line (`window.X = X`, a name in `Object.assign(window, { … })`, a line of a guarded
// bridge) comes off for every name nothing reads as a global, with its line in the file's types/globals/ declaration
// (and that file, once empty). The `export` stays. A name is HELD, and keeps its bridge, when:
//   - an app file reads or sets it: bare, `typeof X` (in a JSDoc type too), `window.X` or `window['X']`, on
//     globalThis, self or window by another name (`var W = window; W.X`, repo.mjs windowAliases);
//   - the word is anywhere in a page, a unit test, a browser spec, a script, the help site, the edge function or the
//     database functions (OUTSIDE): wider than a read, so never a miss;
//   - another app file imports it: a unit test that runs that file's text has its imports cut and reads the global
//     (tests/helpers/app-source.js), until the tests load modules as modules;
//   - an app file holds it as a string, whole or before a dot ('PageStudent.switchStudent'): the keys the app's
//     `window[name]` lookups are handed (the router's page table, Class Manager's getters, the sidebar's click path;
//     --dry lists the lookups). None builds a key from parts (Dec 15 2026); one that did would need a rule here;
//   - it is behind a getter and setter, or its declaration is not the one line `declare var X: typeof import('…').X;`.
// --prove REF: since REF each changed app file is the same program less bridge lines; nothing reads a name that came
// off; every page runs the same files in the same order; a second run changes nothing; and the site built at REF and
// now (npm run build:e2e) differs only in those files and sw.js's fingerprints of them.
//
// --load-time (--dry only for now): each bare read of another module's name made as a file loads (entry-checks.mjs
// loadTimeUse, `called`) gets its real import; the bridge stays. It refuses a name behind a getter and setter or
// that a test sets (readers.mjs), one the file asks for first, an import that would add a file to a page, and one that
// would close an import cycle; and reports each page's run order before and after.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { codeOf } from '../source-code.mjs';
import { bridgeOf, diskRepo, dtsOf, gitRepo, importPath, isAppFile, isAssignBridge } from './repo.mjs';
import { guardedBridgeOf, overlay, sharedBridgeNames, sharedOf, study, windowName } from './repo.mjs';
import { declaredNames } from './declarations.mjs';
import { testSets } from './readers.mjs';
import { cycles, loadTimeUse, runOrder } from './entry-checks.mjs';

/* Everything outside the app folders that can read a global by name: any word in one holds the name. */
const OUTSIDE = /^(?:tests|e2e[^/]*|scripts|help|netlify|supabase\/functions|_dev)\/.*\.(?:[mc]?js|ts|html)$/;
const PAGES = /\.html$|^[^/]+\.m?js$/;
const NOT_OUTSIDE = /^(?:scripts\/modules|docs|node_modules|dist[^/]*|vendor)\//;
const glob = g => {
  const re = g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\/?/g, '.*');
  return new RegExp('^' + re.replace(/(^|[^.])\*/g, '$1[^/]*') + '$');
};
const modulesOf = S => [...S.files.values()].filter(f => f.module);

/** Splices: [{ at, end, text, rank }], applied in order of position, then rank. */
function splice(src, edits) {
  let out = '';
  let cursor = 0;
  for (const e of [...edits].sort((a, b) => a.at - b.at || (a.rank ?? 1) - (b.rank ?? 1))) {
    if (e.at < cursor) throw new Error('two edits overlap');
    out += src.slice(cursor, e.at) + e.text;
    cursor = e.end ?? e.at;
  }
  return out + src.slice(cursor);
}

const lineStart = (src, pos) => src.lastIndexOf('\n', pos - 1) + 1;
const lineEnd = (src, pos) => (src.indexOf('\n', pos) < 0 ? src.length : src.indexOf('\n', pos));

/** Where the import lines go: before the first statement, or before the doc comment right above it. */
function importAt(info) {
  const first = info.ast.body.find(st => !st.directive);
  const doc = info.comments.find(
    c =>
      c.type === 'Block' &&
      c.value.startsWith('*') &&
      c.end <= first.start &&
      !info.src.slice(c.end, first.start).trim(),
  );
  return lineStart(info.src, doc ? doc.start : first.start);
}

/* A bridge line at the top level: a list, a getter and setter, or `window.X = X`. */
function isBridge(st) {
  const e = st.type === 'ExpressionStatement' && st.expression;
  if (!e) return false;
  if (isAssignBridge(e) || sharedBridgeNames(e)) return true;
  const name = e.type === 'AssignmentExpression' && e.operator === '=' ? windowName(e.left) : null;
  return !!name && e.right.type === 'Identifier' && e.right.name === name;
}

const POSITION = new Set(['start', 'end', 'loc', 'range', 'parent']);

/** The same program text: positions, comments and a literal's spelling aside. */
export function sameNode(a, b) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    return typeof a === 'number' && typeof b === 'number' ? Object.is(a, b) : a === b;
  }
  if (a instanceof RegExp || b instanceof RegExp) return String(a) === String(b);
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => sameNode(x, b[i]));
  }
  if (a.type !== b.type) return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    if (POSITION.has(k)) continue;
    if (a.type === 'Literal' && k === 'raw') continue;
    if (!sameNode(a[k], b[k])) return false;
  }
  return true;
}

/** (name, its file) → why the name's bridge must stay, or '' when nothing reads it as a global. */
export function readers(S, repo) {
  const outside = new Map();
  for (const rel of repo.list().filter(f => (OUTSIDE.test(f) || PAGES.test(f)) && !NOT_OUTSIDE.test(f)))
    for (const w of repo.read(rel).match(/[A-Za-z_$][\w$]*/g) || []) if (!outside.has(w)) outside.set(w, rel);
  const files = [...S.files.values()].map(f => {
    const typed = f.comments.flatMap(c => [...c.value.matchAll(/typeof\s+([\w$]+)/g)].map(m => m[1]));
    const strings = new Set([...f.strings].map(s => s.split('.')[0]));
    const imports = f.ast.body.filter(st => st.type === 'ImportDeclaration').flatMap(st => st.specifiers);
    const imported = new Set(imports.map(sp => (sp.imported ? sp.imported.name : '*')));
    return {
      rel: f.rel,
      own: f.reads,
      uses: new Set([...f.reads, ...f.optional, ...f.writes, ...typed]),
      strings,
      imported,
    };
  });
  return (name, owner) => {
    for (const f of files) {
      if ((f.rel === owner ? f.own : f.uses).has(name)) return `read by ${f.rel}`;
      if (f.strings.has(name)) return `a string in ${f.rel}`;
      if (f.rel !== owner && f.imported.has(name)) return `imported by ${f.rel}`;
    }
    return outside.has(name) ? `named in ${outside.get(name)}` : '';
  };
}

/* The file's text less the bridge lines of `gone` (and a bridge comment right above a statement that goes whole). */
function withoutBridge(f, gone) {
  const { src } = f;
  const whole = node => {
    let from = node.start;
    const above = () => f.comments.findLast(c => c.end <= from && !src.slice(c.end, from).trim());
    for (let c; (c = above()) && /bridge/i.test(c.value) && !src.slice(lineStart(src, c.start), c.start).trim();)
      from = c.start;
    return { at: lineStart(src, from), end: Math.min(src.length, lineEnd(src, node.end) + 1), text: '' };
  };
  const cuts = [];
  for (const st of f.ast.body) {
    const e = st.type === 'ExpressionStatement' ? st.expression : null;
    if (guardedBridgeOf(st)) {
      const lines = st.consequent.type === 'BlockStatement' ? st.consequent.body : [st.consequent];
      const off = lines.filter(l => gone.has(windowName(l.expression.left)));
      cuts.push(...(off.length === lines.length ? [whole(st)] : off.map(whole)));
    } else if (e && isAssignBridge(e)) {
      const [list, keep] = [e.arguments[1], e.arguments[1].properties.map(p => p.key.name).filter(n => !gone.has(n))];
      if (!keep.length) cuts.push(whole(st));
      else if (keep.length < list.properties.length)
        cuts.push({ at: list.start, end: list.end, text: `{ ${keep.join(', ')} }` });
    } else if (e && isBridge(st) && gone.has(windowName(e.left))) cuts.push(whole(st));
  }
  return splice(src, cuts);
}

/** --unread: { edits: Map(file → its new text, or null to delete it), off: Map(file → names), held: [{ name, rel,
    why }], left: unread names in files out of scope, by folder, sites: the app's window[name] lookups }. */
export function planUnread(repo, { only = [], not = [] } = {}) {
  const S = study(repo);
  const why = readers(S, repo);
  const [yes, no] = [only.map(glob), not.map(glob)];
  const inScope = rel => (!yes.length || yes.some(re => re.test(rel))) && !no.some(re => re.test(rel));
  const [edits, off, held, left] = [new Map(), new Map(), [], {}];
  const hold = (name, rel, text) => !!text && held.push({ name, rel, why: text });
  for (const f of modulesOf(S)) {
    const shared = sharedOf(f);
    const names = [...bridgeOf(f)].filter(
      n => !hold(n, f.rel, shared.has(n) ? 'behind a getter and setter' : why(n, f.rel)),
    );
    const dir = f.rel.split('/')[0];
    if (!inScope(f.rel)) left[dir] = (left[dir] || 0) + names.length;
    if (!inScope(f.rel) || !names.length) continue;
    /* The declaration: that one line goes; a name declared any other way keeps its bridge. */
    const dts = repo.read(dtsOf(f.rel)) || '';
    const line = n => new RegExp(`^declare var ${n}: typeof import\\('[^']+'\\)\\.${n};\\n`, 'm');
    const text = names.reduce((t, n) => t.replace(line(n.replace(/\$/g, '\\$')), ''), dts);
    const still = declaredNames(text);
    const gone = names.filter(n => !hold(n, f.rel, still.has(n) && `declared another way in ${dtsOf(f.rel)}`));
    if (!gone.length) continue;
    off.set(f.rel, gone);
    edits.set(f.rel, withoutBridge(f, new Set(gone)));
    if (text !== dts) edits.set(dtsOf(f.rel), text.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '').trim() ? text : null);
  }
  const lineOf = (f, at) => f.src.slice(0, at).split('\n').length;
  const sites = [...S.files.values()].flatMap(f => f.computed.map(at => `${f.rel}:${lineOf(f, at)}`));
  return { edits, off, held, left, sites };
}

/* A repo's files as a parser reads them, their types blanked. */
const codeIn = repo => rel => {
  const text = repo.read(rel);
  return text === null ? null : codeOf(rel, text);
};

/* Each page: the modules it runs, in order. */
const pageOrders = (S, read) =>
  S.pages.map(p => [
    p.rel,
    runOrder(
      p.tags.filter(t => t.attrs.type === 'module' && t.path && isAppFile(t.path)).map(t => t.path),
      read,
    ),
  ]);

/** --unread --prove, less the build: { ok, lines, touched } for the app files changed since `oldRepo`. */
export function proveUnread(oldRepo, newRepo, opts) {
  const [So, Sn] = [study(oldRepo), study(newRepo)];
  const [problems, removed, touched] = [[], [], []];
  const body = f => f.ast.body.filter(st => !isBridge(st) && !guardedBridgeOf(st));
  for (const rel of new Set([...So.files.keys(), ...Sn.files.keys()])) {
    const [was, now] = [So.files.get(rel), Sn.files.get(rel)];
    if (!was || !now) problems.push(`${rel} was ${was ? 'deleted' : 'added'}`);
    if (!was || !now || was.src === now.src) continue;
    touched.push(rel);
    const [a, b] = [body(was), body(now)];
    if (a.length !== b.length || a.some((st, i) => !sameNode(st, b[i])))
      problems.push(`${rel} changed outside its bridge`);
    for (const n of bridgeOf(now)) if (!bridgeOf(was).has(n)) problems.push(`${rel} gained a bridge for ${n}`);
    for (const n of bridgeOf(was)) if (!bridgeOf(now).has(n)) removed.push([n, rel]);
  }
  const why = readers(Sn, newRepo);
  for (const [n, rel] of removed) {
    if (why(n, rel)) problems.push(`${n} (${rel}) came off its bridge and is ${why(n, rel)}`);
    if (declaredNames(newRepo.read(dtsOf(rel)) || '').has(n)) problems.push(`${dtsOf(rel)} still declares ${n}`);
  }
  const orders = S => JSON.stringify(pageOrders(S, codeIn(S.repo)));
  if (orders(So) !== orders(Sn)) problems.push('a page runs its files in another order');
  const again = planUnread(newRepo, opts).edits.size;
  if (again) problems.push(`running --unread again would change ${again} files`);
  const proved = [
    `${removed.length} names came off the bridges of ${touched.length} files, each the same program less bridge lines`,
    'nothing reads a name that came off; every page runs the same files in the same order; a second run changes nothing',
  ];
  const lines = problems.length ? problems.map(p => 'NOT PROVED: ' + p) : proved.map(p => 'PROVED: ' + p);
  return { ok: !problems.length, lines, touched };
}

/* --prove's last step: the site built at `ref` and now is the same but for the touched files and sw.js's fingerprints. */
function proveBuild(root, ref, touched) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'unbridge-'));
  const env = { ...process.env, COMMIT_REF: 'unbridge-proof' };
  const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: 'pipe', env });
  const built = dir => {
    run('bash', ['scripts/build-e2e.sh'], dir);
    const out = new Map();
    for (const rel of fs.readdirSync(path.join(dir, 'dist'), { recursive: true })) {
      const file = path.join(dir, 'dist', rel);
      if (!fs.statSync(file).isFile()) continue;
      const bytes = fs.readFileSync(file);
      const text = rel === 'sw.js' ? String(bytes).replace(/^const PRECACHE_FINGERPRINTS = .*;$/m, '') : bytes;
      out.set(rel, createHash('sha1').update(text).digest('hex'));
    }
    return out;
  };
  try {
    run('git', ['worktree', 'add', '--detach', tmp, ref], root);
    fs.symlinkSync(path.join(root, 'node_modules'), path.join(tmp, 'node_modules'));
    const [was, now] = [built(tmp), built(root)];
    const differ = [...new Set([...was.keys(), ...now.keys()])].filter(f => was.get(f) !== now.get(f));
    const stray = differ.filter(f => !touched.includes(f));
    if (stray.length) return `NOT PROVED: the built site also differs in ${stray.slice(0, 8).join(', ')}`;
    return `PROVED: the built site (${now.size} files) differs only in ${differ.length} changed files and sw.js's fingerprints`;
  } finally {
    run('git', ['worktree', 'remove', '--force', tmp], root);
  }
}

/** --load-time: { pairs: [{ file, name, owner }], refused: [{ file, name, owner, why }], edits, pages: [{ rel, files,
    moved, gained }] }, `moved` the files that would run before one they run after today. */
export function planLoadTime(repo) {
  const S = study(repo);
  const seams = testSets(repo);
  const owners = new Map(modulesOf(S).flatMap(f => [...bridgeOf(f)].map(n => [n, f])));
  const before = pageOrders(S, codeIn(repo));
  const [pairs, refused] = [[], []];
  for (const f of modulesOf(S))
    for (const name of loadTimeUse(codeOf(f.rel, f.src), { called: true }).reads) {
      const owner = owners.get(name);
      if (!owner || owner === f || f.top.has(name)) continue;
      const lacks = before.find(([, order]) => order.includes(f.rel) && !order.includes(owner.rel));
      const why =
        (sharedOf(owner).has(name) && 'it is behind a getter and setter') ||
        (seams.has(name) && 'a test sets it') ||
        ((f.optional.has(name) || !f.bare.has(name)) && 'the file asks for it first (typeof, window.X)') ||
        (lacks && `a page that runs the file does not load the name's (${lacks[0]})`);
      (why ? refused : pairs).push({ file: f.rel, name, owner: owner.rel, why });
    }
  /* An import that would close a cycle is refused, and the rest planned again. */
  for (;;) {
    const edits = new Map();
    for (const f of modulesOf(S).filter(f => pairs.some(p => p.file === f.rel)))
      edits.set(
        f.rel,
        withImports(
          f,
          pairs.filter(p => p.file === f.rel),
        ),
      );
    const then = codeIn(overlay(repo, edits));
    const loops = cycles([...edits.keys()], then);
    const bad = pairs.filter(p => loops.some(part => part.includes(p.file) && part.includes(p.owner)));
    for (const p of bad)
      refused.push({ ...pairs.splice(pairs.indexOf(p), 1)[0], why: 'the import would close a cycle' });
    if (bad.length) continue;
    const pages = pageOrders(S, then).map(([rel, now], i) => {
      const at = new Map(before[i][1].map((r, k) => [r, k]));
      const moved = now.filter((r, k) => at.has(r) && now.slice(k + 1).some(x => at.get(x) < at.get(r)));
      return { rel, files: at.size, moved, gained: now.filter(r => !at.has(r)) };
    });
    return { pairs, refused, edits, pages };
  }
}

/* A file's text with its new imports: a name joins the import the file has from that module, else a new line. */
function withImports(f, pairs) {
  const [edits, fresh] = [[], []];
  for (const owner of new Set(pairs.map(p => p.owner))) {
    const names = pairs.filter(p => p.owner === owner).map(p => p.name);
    const from = importPath(f.rel, owner);
    const named = st => st.specifiers.length && st.specifiers.every(s => s.type === 'ImportSpecifier');
    const had = f.ast.body.find(st => st.type === 'ImportDeclaration' && st.source.value === from && named(st));
    if (had) edits.push({ at: had.specifiers.at(-1).end, text: ', ' + names.sort().join(', ') });
    else fresh.push(`import { ${names.sort().join(', ')} } from '${from}';`);
  }
  const last = f.ast.body.findLast(st => st.type === 'ImportDeclaration');
  if (fresh.length && last) edits.push({ at: lineEnd(f.src, last.end), text: '\n' + fresh.join('\n') });
  else if (fresh.length) edits.push({ at: importAt(f), text: fresh.join('\n') + '\n\n', rank: 0 });
  return splice(f.src, edits);
}

function main() {
  const args = process.argv.slice(2);
  const all = flag => args.filter((a, i) => args[i - 1] === flag);
  const opts = { only: all('--only'), not: all('--not') };
  const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  const repo = diskRepo(root);
  const tally = (list, key) => {
    const n = {};
    for (const x of list) n[key(x)] = (n[key(x)] || 0) + 1;
    return Object.entries(n)
      .map(([k, v]) => `${k}: ${v}`)
      .join('; ');
  };
  if (args.includes('--load-time') && args.includes('--dry')) {
    const r = planLoadTime(repo);
    const count = key => new Set(r.pairs.map(p => p[key])).size;
    console.log(
      `${r.pairs.length} load-time reads of ${count('owner')} files' names become imports in ${count('file')} files`,
    );
    for (const p of r.pages.filter(p => !p.rel.includes('#') || p.moved.length || p.gained.length))
      console.log(
        `  ${p.rel}: ${p.files} files; run earlier: ${p.moved.join(', ') || 'none'}; gained: ${p.gained.join(', ') || 'none'}`,
      );
    console.log(`Refused (${r.refused.length}): ${tally(r.refused, p => p.why.replace(/ \(.*/, ''))}`);
    for (const p of r.refused.filter(p => /cycle|page/.test(p.why)))
      console.log(`  ${p.file} reads ${p.name} (${p.owner}): ${p.why}`);
    return;
  }
  if (!args.includes('--unread')) {
    console.error(
      'usage: unbridge.mjs --unread [--only GLOB]… [--not GLOB]… [--dry | --prove REF] | --load-time --dry',
    );
    process.exit(2);
  }
  if (args.includes('--prove')) {
    const ref = args[args.indexOf('--prove') + 1];
    const r = proveUnread(gitRepo(root, ref), repo, opts);
    const lines = r.ok ? [...r.lines, proveBuild(root, ref, r.touched)] : r.lines;
    console.log(lines.join('\n'));
    process.exit(lines.every(l => l.startsWith('PROVED')) ? 0 : 1);
  }
  const r = planUnread(repo, opts);
  for (const [rel, names] of r.off) console.log(`${rel}: ${names.length} off (${names.join(', ')})`);
  const gone = [...r.edits].filter(([, text]) => text === null).map(([rel]) => rel);
  const total = [...r.off.values()].flat().length;
  console.log(
    `\n${total} unread names come off the bridges of ${r.off.size} files; ${gone.length} declaration files go.`,
  );
  console.log(`Held (${r.held.length}): ${tally(r.held, h => h.why.replace(/ (by|in) \S+$/, ''))}`);
  for (const h of r.held.filter(h => /^(a string|declared)/.test(h.why)))
    console.log(`  ${h.name} (${h.rel}): ${h.why}`);
  console.log(`The app's window[name] lookups (${r.sites.length}): ${r.sites.join(', ')}`);
  console.log(`Unread names in files out of scope, by folder: ${JSON.stringify(r.left)}`);
  if (args.includes('--dry') || !r.edits.size) return;
  for (const [rel, text] of r.edits)
    text === null ? fs.rmSync(path.join(root, rel)) : fs.writeFileSync(path.join(root, rel), text);
  const formatted = [...r.edits.keys()].filter(isAppFile);
  execFileSync('npx', ['prettier', '--write', '--log-level', 'warn', ...formatted], { cwd: root, stdio: 'inherit' });
  console.log(`\nWritten (${r.edits.size} files) and formatted. Commit, then run --prove with the commit before it.`);
}

if (import.meta.url === 'file://' + process.argv[1]) main();
