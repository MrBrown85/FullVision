// scripts/modules/repo.mjs: what the module tools read of the repository. Every app file is parsed
// once, for the globals it offers, reads and writes; every page, for its script tags. A repo is { list, read }, so
// the same code reads the working tree, a commit (for --prove) or a fixture folder (the tests).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';
import { analyze as scopes } from 'eslint-scope';
import { sourceTypeOf } from '../source-type.mjs';
import { DIRS } from '../typecheck-ratchet.mjs';
import { codeOf, isCodeFile } from '../source-code.mjs';
import { definedIn } from '../lint-globals.mjs';
import { ENTRY_ATTR, entryImports } from './entry-list.mjs';

const git = (cwd, args) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28, stdio: 'pipe' });

function filesOnDisk(root, dir = '', out = []) {
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = dir ? dir + '/' + e.name : e.name;
    if (e.isDirectory()) {
      if (e.name !== 'node_modules' && !e.name.startsWith('.')) filesOnDisk(root, rel, out);
    } else out.push(rel);
  }
  return out;
}

/** The working tree: the files git tracks, or every file in a folder git does not hold (a fixture). */
export function diskRepo(root) {
  let files;
  try {
    files = git(root, ['ls-files', '-z', '--full-name', '.']).split('\0').filter(Boolean);
    if (git(root, ['rev-parse', '--show-prefix']).trim()) files = null; // a folder inside the repo: a fixture
  } catch {
    files = null;
  }
  files ||= filesOnDisk(root);
  const read = rel => (fs.existsSync(path.join(root, rel)) ? fs.readFileSync(path.join(root, rel), 'utf8') : null);
  return { root, list: () => files.filter(f => fs.existsSync(path.join(root, f))), read };
}

/** A commit, for --prove: the files as they were at `ref`. */
export function gitRepo(root, ref) {
  const files = git(root, ['ls-tree', '-r', '-z', '--name-only', ref]).split('\0').filter(Boolean);
  const have = new Set(files);
  return { root, list: () => files, read: rel => (have.has(rel) ? git(root, ['show', `${ref}:${rel}`]) : null) };
}

/** A repo with some files' text replaced: a result before it is written. */
export function overlay(repo, edits) {
  const files = [...new Set([...repo.list(), ...edits.keys()])];
  return { root: repo.root, list: () => files, read: rel => (edits.has(rel) ? edits.get(rel) : repo.read(rel)) };
}

export const isAppFile = rel => isCodeFile(rel) && DIRS.some(d => rel.startsWith(d + '/'));
export const isPage = rel => rel.endsWith('.html') && !rel.startsWith('docs/');
export const WINDOW = new Set(['window', 'globalThis', 'self']);
export const dtsOf = rel => 'types/globals/' + rel.replace(/\.(js|ts)$/, '.d.ts');

/** A module's path as an import from `from`: './x.js', '../shared/x.js'. */
export function importPath(from, to) {
  const p = path.posix.relative(path.posix.dirname(from), to);
  return p.startsWith('.') ? p : './' + p;
}

/** `window.X` (or globalThis.X, self.X) as a name, else null. With `aliases` (windowAliases), `W.X` too, and a
    lookup by a string, `window['X']`. */
export function windowName(n, aliases) {
  if (!n || n.type !== 'MemberExpression' || n.object.type !== 'Identifier') return null;
  if (!WINDOW.has(n.object.name) && !(aliases && aliases.has(n.object.name))) return null;
  if (!n.computed) return n.property.type === 'Identifier' ? n.property.name : null;
  return aliases && n.property.type === 'Literal' && typeof n.property.value === 'string' ? n.property.value : null;
}

/** The names that stand for window in a file: `var W = window` (a cast or a `typeof window` choice between them
    allowed), `W = window`, and the parameter of a closure that is handed one, `(function (w) { … })(window)`. Any
    binding of that name anywhere in the file counts, so a same-named variable elsewhere adds reads, never hides one
    (unbridge.mjs must see every read before it calls a name unread: 123 files read 271 names this way, Dec 15 2026). */
export function windowAliases(ast) {
  const names = new Set();
  const isWindow = n =>
    !!n &&
    (n.type === 'Identifier'
      ? WINDOW.has(n.name) || names.has(n.name)
      : n.type === 'ConditionalExpression'
        ? isWindow(n.consequent) || isWindow(n.alternate)
        : n.type === 'LogicalExpression' && (isWindow(n.left) || isWindow(n.right)));
  for (let size = -1; size !== names.size;) {
    size = names.size;
    walk.full(ast, n => {
      if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier' && isWindow(n.init)) names.add(n.id.name);
      if (n.type === 'AssignmentExpression' && n.left.type === 'Identifier' && isWindow(n.right))
        names.add(n.left.name);
      if (n.type === 'CallExpression' && /Function/.test(n.callee.type))
        n.arguments.forEach((a, i) => {
          const param = n.callee.params[i];
          if (isWindow(a) && param && param.type === 'Identifier') names.add(param.name);
        });
    });
  }
  return names;
}

/** A script or a module, parsed: { ast, comments }. */
export function parse(src) {
  const comments = [];
  const ast = acorn.parse(src, {
    ecmaVersion: 'latest',
    sourceType: sourceTypeOf(src),
    ranges: true,
    locations: true,
    onComment: comments,
  });
  return { ast, comments };
}

/** One app file: what it offers, reads and writes as globals. */
export function readAppFile(rel, src) {
  const { ast, comments } = parse(codeOf(rel, src));
  const manager = scopes(ast, { ecmaVersion: 2026, sourceType: ast.sourceType, range: true });
  const bare = new Set();
  const writes = new Set();
  for (const r of manager.globalScope.through) {
    if (r.isRead()) bare.add(r.identifier.name);
    if (r.isWrite()) writes.add(r.identifier.name);
  }
  const reads = new Set(bare);
  /* A global the file asks about before it uses it (`window.X`, `typeof X`): one it can do without. An import
     would make the file fail whenever X's file fails to load. */
  const optional = new Set();
  /* Window by another name, a lookup whose key is worked out (`window[name]`: its position), and every whole string:
     a name one of those lookups could be handed (unbridge.mjs holds each). */
  const aliases = windowAliases(ast);
  const computed = [];
  const strings = new Set();
  walk.ancestor(ast, {
    MemberExpression(n, _s, anc) {
      const name = windowName(n, aliases);
      const parent = anc[anc.length - 2];
      if (parent && parent.type === 'AssignmentExpression' && parent.left === n) return;
      if (name) {
        reads.add(name);
        optional.add(name);
      } else if (
        n.computed &&
        n.object.type === 'Identifier' &&
        (WINDOW.has(n.object.name) || aliases.has(n.object.name))
      )
        computed.push(n.start);
    },
    Literal(n) {
      if (typeof n.value === 'string') strings.add(n.value);
    },
    TemplateElement(n) {
      strings.add(n.value.cooked);
    },
    /* `typeof X`: the file checks that X is there before it uses it. */
    UnaryExpression(n) {
      if (n.operator === 'typeof' && n.argument.type === 'Identifier') optional.add(n.argument.name);
    },
  });
  return {
    rel,
    src,
    ast,
    comments,
    module: ast.sourceType === 'module',
    offers: new Set(definedIn(ast)),
    top: declaredAtTop(ast),
    bare,
    reads,
    optional,
    writes,
    computed,
    strings,
  };
}

/** `window.X = e;` as { name, right }, else null. */
function windowSetOf(st) {
  const e = st && st.type === 'ExpressionStatement' ? st.expression : null;
  const name = e && e.type === 'AssignmentExpression' && e.operator === '=' ? windowName(e.left) : null;
  return name ? { name, right: e.right } : null;
}

/* `typeof window !== 'undefined'`, either way round, `!==` or `!=`. */
function isWindowGuard(test) {
  if (!test || test.type !== 'BinaryExpression' || !/^!==?$/.test(test.operator)) return false;
  const isTypeof = n =>
    n.type === 'UnaryExpression' &&
    n.operator === 'typeof' &&
    n.argument.type === 'Identifier' &&
    n.argument.name === 'window';
  const isUndefined = n => n.type === 'Literal' && n.value === 'undefined';
  return (isTypeof(test.left) && isUndefined(test.right)) || (isUndefined(test.left) && isTypeof(test.right));
}

/**
 * The names a top-level `if (typeof window !== 'undefined') window.X = X;` (or a block of such lines) puts
 * on window, else null when `st` is not exactly that shape. Whether the file declares each X is the caller's check.
 */
export function guardedBridgeOf(st) {
  if (!st || st.type !== 'IfStatement' || st.alternate || !isWindowGuard(st.test)) return null;
  const body = st.consequent.type === 'BlockStatement' ? st.consequent.body : [st.consequent];
  if (!body.length) return null;
  const names = [];
  for (const line of body) {
    const set = windowSetOf(line);
    if (!set || set.right.type !== 'Identifier' || set.right.name !== set.name) return null;
    names.push(set.name);
  }
  return names;
}

/* The names a file declares at its top level, exported or not. */
function declaredAtTop(ast) {
  const out = new Set();
  for (const st of ast.body) {
    const d = st.type === 'ExportNamedDeclaration' ? st.declaration : st;
    if (!d) continue;
    if (d.type === 'VariableDeclaration')
      for (const x of d.declarations) if (x.id.type === 'Identifier') out.add(x.id.name);
    if (/^(FunctionDeclaration|ClassDeclaration)$/.test(d.type) && d.id) out.add(d.id.name);
  }
  return out;
}

/** What a module puts on window for the classic files: the names in its bridge lines, and the names it declares
    that a guarded bridge sets. */
export function bridgeOf(info) {
  const names = new Set();
  const own = declaredAtTop(info.ast);
  for (const st of info.ast.body) {
    for (const n of guardedBridgeOf(st) || []) if (own.has(n)) names.add(n);
    const e = st.type === 'ExpressionStatement' ? st.expression : null;
    if (!e) continue;
    const name = e.type === 'AssignmentExpression' ? windowName(e.left) : null;
    if (name && e.right.type === 'Identifier' && e.right.name === name) names.add(name);
    if (isAssignBridge(e)) for (const p of e.arguments[1].properties) names.add(p.key.name);
    for (const n of sharedBridgeNames(e) || []) names.add(n);
  }
  return names;
}

/** The names a module shares through a getter and setter on window. */
export function sharedOf(info) {
  const names = new Set();
  for (const st of info.ast.body)
    if (st.type === 'ExpressionStatement') for (const n of sharedBridgeNames(st.expression) || []) names.add(n);
  return names;
}

/**
 * `Object.defineProperties(window, { X: { get: () => X, set: value => (X = value) }, … })`: its
 * names, else null. Every property must have exactly that shape, so the getter reads X and the setter sets X.
 */
export function sharedBridgeNames(e) {
  if (
    !e ||
    e.type !== 'CallExpression' ||
    e.callee.type !== 'MemberExpression' ||
    e.callee.computed ||
    e.callee.object.name !== 'Object' ||
    e.callee.property.name !== 'defineProperties' ||
    e.arguments.length !== 2 ||
    e.arguments[0].type !== 'Identifier' ||
    !WINDOW.has(e.arguments[0].name) ||
    e.arguments[1].type !== 'ObjectExpression'
  )
    return null;
  const names = [];
  for (const p of e.arguments[1].properties) {
    const name = p.type === 'Property' && !p.computed && p.key.type === 'Identifier' ? p.key.name : null;
    if (!name || p.value.type !== 'ObjectExpression' || !/^[23]$/.test(String(p.value.properties.length))) return null;
    const [get, set, conf] = p.value.properties.map(q => (q.type === 'Property' && !q.computed ? q : null));
    if (!get || !set || get.key.name !== 'get' || set.key.name !== 'set') return null;
    /* A name a test sets has `configurable: true`, so vi.spyOn can put its spy on the getter. */
    if (p.value.properties.length === 3 && !(conf && conf.key.name === 'configurable' && conf.value.value === true))
      return null;
    const g = get.value;
    const s = set.value;
    const getsName =
      g.type === 'ArrowFunctionExpression' && !g.params.length && g.body.type === 'Identifier' && g.body.name === name;
    const param = s.type === 'ArrowFunctionExpression' && s.params.length === 1 ? s.params[0] : null;
    const a = param && s.body.type === 'AssignmentExpression' ? s.body : null;
    const setsName =
      param &&
      param.type === 'Identifier' &&
      param.name !== name &&
      a &&
      a.operator === '=' &&
      a.left.type === 'Identifier' &&
      a.left.name === name &&
      a.right.type === 'Identifier' &&
      a.right.name === param.name;
    if (!getsName || !setsName || g.async || s.async) return null;
    names.push(name);
  }
  return names.length ? names : null;
}

/** `Object.assign(window, { a, b })`: the bridge for a file of plain names. */
export function isAssignBridge(e) {
  return (
    e.type === 'CallExpression' &&
    e.callee.type === 'MemberExpression' &&
    e.callee.object.name === 'Object' &&
    e.callee.property.name === 'assign' &&
    e.arguments.length === 2 &&
    e.arguments[0].type === 'Identifier' &&
    WINDOW.has(e.arguments[0].name) &&
    e.arguments[1].type === 'ObjectExpression' &&
    e.arguments[1].properties.every(
      p => p.type === 'Property' && p.shorthand && p.key.type === 'Identifier' && p.value.type === 'Identifier',
    )
  );
}

/* Where an HTML comment that starts at c ends, as a browser reads it:
   `<!-->` and `<!--->` close at once; otherwise the first `-->` or `--!>`. */
function commentEnd(html, c) {
  const k = c + 4;
  if (html.startsWith('>', k)) return k + 1;
  if (html.startsWith('->', k)) return k + 2;
  const a = html.indexOf('-->', k);
  const b = html.indexOf('--!>', k);
  const end = Math.min(a < 0 ? Infinity : a + 3, b < 0 ? Infinity : b + 4);
  return end === Infinity ? html.length : end;
}

/** Every <script> tag outside HTML comments: { start, end, attrs, repeated, content }.
    A repeated attribute keeps its first value, as a browser does, and is named in `repeated`. */
export function scriptTags(html) {
  const lower = html.toLowerCase();
  const tags = [];
  let i = 0;
  while (i < html.length) {
    const s = lower.indexOf('<script', i);
    if (s < 0) break;
    const c = lower.indexOf('<!--', i);
    if (c >= 0 && c < s) {
      i = commentEnd(html, c);
      continue;
    }
    if (!/[\s>/]/.test(html[s + 7] || '')) {
      i = s + 7;
      continue;
    }
    let j = s + 7;
    let q = null;
    for (; j < html.length; j++) {
      const ch = html[j];
      if (q) {
        if (ch === q) q = null;
      } else if (ch === '"' || ch === "'") q = ch;
      else if (ch === '>') break;
    }
    const attrs = {};
    const repeated = [];
    const re = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    let a;
    const text = html.slice(s + 7, j);
    while ((a = re.exec(text))) {
      const name = a[1].toLowerCase();
      if (name in attrs) repeated.push(name);
      else attrs[name] = a[2] ?? a[3] ?? a[4] ?? '';
    }
    const close = lower.indexOf('</script', j + 1);
    const contentEnd = close < 0 ? html.length : close;
    const end = close < 0 ? html.length : lower.indexOf('>', close) + 1 || html.length;
    tags.push({ start: s, end, attrs, repeated, content: html.slice(j + 1, contentEnd) });
    i = end;
  }
  return tags;
}

/** A tag's src as a repo path, 'external', or null for an inline script. */
export function srcPath(page, src) {
  if (src === undefined) return null;
  const clean = src.replace(/[?#].*$/, '');
  if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(clean)) return 'external';
  if (clean.startsWith('/')) return path.posix.normalize(clean.slice(1));
  return path.posix.normalize(path.posix.join(path.posix.dirname(page), clean));
}

/** Every page and its script tags, each tag with the repo path it loads. */
export function readPages(repo) {
  return repo
    .list()
    .filter(isPage)
    .map(rel => {
      const html = repo.read(rel);
      const tags = scriptTags(html).flatMap(t => {
        const at = srcPath(rel, t.attrs.src);
        /* A page's entry module (entry.mjs) stands for the files it imports, as module tags in its order. */
        if (!(ENTRY_ATTR in t.attrs) || (t.attrs.type || '').toLowerCase() !== 'module' || repo.read(at) === null)
          return [{ ...t, path: at }];
        return entryImports(repo.read(at), at).map(p => ({
          attrs: { type: 'module', src: '/' + p },
          content: '',
          path: p,
          entry: at,
        }));
      });
      return { rel, html, tags };
    })
    .filter(p => p.tags.some(t => t.path && isAppFile(t.path)));
}

/** Every app file and page of the repository, read. */
export function study(repo) {
  const files = new Map();
  for (const rel of repo.list().filter(isAppFile)) {
    try {
      files.set(rel, readAppFile(rel, repo.read(rel)));
    } catch (e) {
      throw new Error(`${rel} does not parse: ${e.message}`);
    }
  }
  return { repo, files, pages: readPages(repo) };
}
