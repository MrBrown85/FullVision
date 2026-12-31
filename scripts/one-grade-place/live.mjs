// What is live: every file the live builds are made from (FV_LAYER=new), found by following their imports from where each
// starts. Nothing is built, so it takes a second or two.
//   the computer app and its worker, the phone page, the student page    vite.app.config.mjs, vite.config.mjs
//   the teacher's iPhone pack                                            scripts/build-teacher-pack.mjs
//   the student math student-submit is given, and the edge functions     scripts/build-student-math.mjs, supabase/functions
import { globSync, readFileSync, statSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { parseSync } from '@babel/core';
import { twinOf } from '../new-door.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const PACK = 'scripts/build-teacher-pack.mjs';
const CODE = /\.(?:[mc]?js|tsx?)$/;

/** @typedef {{ from: string, names: string[] }} Import `names`: '*' is all of it, and none is only loading it. */
/** @typedef {{ file: string, text: string, tree: any, imports: Import[], unread: string[] }} Source `unread`: imports whose
    path isn't written out */

/** @param {string} text @param {string} file */
export const parse = (text, file) =>
  /** @type {any} */ (
    parseSync(text, {
      filename: file,
      configFile: false,
      babelrc: false,
      parserOpts: {
        sourceType: 'module',
        errorRecovery: true,
        plugins: [...(/tsx?$/.test(file) ? ['typescript'] : []), ...(/x$/.test(file) ? ['jsx'] : [])],
      },
    })
  ).program;

const SKIPPED = new Set(['loc', 'leadingComments', 'trailingComments', 'innerComments', 'extra']);
/** Every node under `node`, itself first, with those above it. @param {any} node @param {(node: any, above: any[]) => void} see */
export function walk(node, see, above = []) {
  if (!node || typeof node.type !== 'string') return;
  see(node, above);
  const under = [node, ...above];
  for (const key in node) {
    if (SKIPPED.has(key)) continue;
    const value = node[key];
    if (Array.isArray(value)) for (const each of value) walk(each, see, under);
    else if (value && typeof value === 'object') walk(value, see, under);
  }
}

const nameOf = (/** @type {any} */ node) => node.name ?? node.value;
/** What is taken from another file, less its types. Null: only types. @param {any} node @returns {string[] | null} */
function namesIn(node) {
  if (node.importKind === 'type' || node.exportKind === 'type') return null;
  if (node.type === 'ExportAllDeclaration') return ['*'];
  const all = node.specifiers ?? [];
  const real = all.filter((/** @type {any} */ one) => one.importKind !== 'type' && one.exportKind !== 'type');
  if (all.length && !real.length) return null;
  return real.map((/** @type {any} */ one) =>
    one.type === 'ImportSpecifier' ? nameOf(one.imported) : one.type === 'ExportSpecifier' ? nameOf(one.local) : '*',
  );
}

/** A path written out, in quotes or in backticks. @param {any} node */
const written = node =>
  node?.type === 'TemplateLiteral' && !node.expressions.length ? node.quasis[0].value.cooked : node?.value;

/** The paths a node loads code from, beside an import line: import('./x.ts'), import.meta.glob('./*.ts') and new URL('./x.ts',
    import.meta.url), which is how a worker is named. Null: it loads none. @param {any} node @returns {any[] | null} */
function loadedBy(node) {
  if (node.type === 'ImportExpression') return [node.source];
  const { callee, arguments: given } = node;
  if (callee?.type === 'Import') return [given[0]];
  if (callee?.object?.type === 'MetaProperty' && callee.property.name === 'glob')
    return given[0].elements ?? [given[0]];
  const isHere = given?.[1]?.object?.type === 'MetaProperty';
  return node.type === 'NewExpression' && callee.name === 'URL' && isHere ? [given[0]] : null;
}

/** @param {any} tree @param {string} text */
function importsOf(tree, text) {
  /** @type {Import[]} */
  const imports = [];
  /** @type {string[]} */
  const unread = [];
  walk(tree, node => {
    if (/^(?:Import|ExportNamed|ExportAll)Declaration$/.test(node.type) && node.source) {
      const names = namesIn(node);
      if (names) imports.push({ from: node.source.value, names });
    }
    for (const asked of loadedBy(node) ?? []) {
      const from = written(asked);
      if (typeof from === 'string') imports.push({ from, names: ['*'] });
      else unread.push(text.slice(node.start, node.end).replace(/\s+/g, ' '));
    }
  });
  return { imports, unread };
}

/** The files the iPhone pack runs, as its own script lists them. @param {string} root */
function packStarts(root) {
  /** @type {string[]} */
  const files = [];
  walk(parse(readFileSync(resolve(root, PACK), 'utf8'), PACK), node => {
    if (node.type === 'FunctionDeclaration' && node.id.name === 'packTeacherPack')
      walk(node, each => void (each.type === 'StringLiteral' && CODE.test(each.value) && files.push(each.value)));
  });
  return files;
}

/** @param {string} root */
const startsOf = root => [
  { from: ['app/main.tsx', 'app/worker.ts', 'teacher-mobile/entry.js', 's/entry.js'] },
  { from: ['scripts/student-math/entry.mjs', ...globSync('supabase/functions/*/index.ts', { cwd: root })] },
  { from: packStarts(root), isApp: true },
];

/** Each answer is worked out once a run, however often it is asked for. @template In, Out @param {(asked: In) => Out} find */
export function once(find) {
  /** @type {Map<In, Out>} */
  const had = new Map();
  return (/** @type {In} */ asked) => {
    if (!had.has(asked)) had.set(asked, find(asked));
    return /** @type {Out} */ (had.get(asked));
  };
}
export const readOnce = once((/** @type {string} */ path) => readFileSync(path, 'utf8'));
const isThere = once((/** @type {string} */ path) => statSync(path, { throwIfNoEntry: false })?.isFile() ?? false);

/** @type {Map<string, Source>} */
const parsed = new Map();
/** @param {string} root @param {string} file @param {Record<string, string>} edits @returns {Source} */
function sourceOf(root, file, edits) {
  const text = edits[file] ?? readOnce(resolve(root, file));
  const had = parsed.get(file);
  if (had?.text === text) return had;
  const tree = parse(text, file);
  const source = { file, text, tree, ...importsOf(tree, text) };
  parsed.set(file, source);
  return source;
}

/** Every live file, parsed. `root`: a copy of the repo. `edits`: files as they would be, for a test.
    @param {string} [root] @param {Record<string, string>} [edits] @returns {Map<string, Source>} by its path from `root` */
export function liveFiles(root = ROOT, edits = {}) {
  /** @type {Map<string, Source>} */
  const read = new Map();
  for (const start of startsOf(root))
    for (const [file, source] of filesFrom(start, root, edits)) read.set(file, source);
  return read;
}

/** The files each live page and the iPhone app's pack are made from, apart: what one has another may not. */
export function liveBuilds(root = ROOT, edits = {}) {
  const starts = {
    computer: { from: ['app/main.tsx'] },
    phone: { from: ['teacher-mobile/entry.js'] },
    student: { from: ['s/entry.js'] },
    'iPhone app': { from: packStarts(root), isApp: true },
  };
  return Object.fromEntries(Object.entries(starts).map(([name, start]) => [name, filesFrom(start, root, edits)]));
}

/** @param {{ from: string[], isApp?: boolean }} start @param {string} root @param {Record<string, string>} edits */
function filesFrom({ from, isApp = false }, root, edits) {
  /** @type {Map<string, Source>} */
  const read = new Map();
  const waiting = [...from];
  const seen = new Set(waiting);
  if (!waiting.length) throw new Error(`No files to start from: has ${PACK} changed?`);
  for (let file = waiting.pop(); file; file = waiting.pop()) {
    const source = sourceOf(root, file, edits);
    read.set(file, source);
    for (const each of source.imports)
      for (const next of filesAt(root, file, each.from, { isApp, edits }) ?? []) {
        if (!seen.has(next)) waiting.push(next);
        seen.add(next);
      }
  }
  return read;
}

/** The endings vite tries, after the path as it is written. */
const ENDINGS = ['', '.ts', '.tsx', '.js', '.mjs', '.jsx', '/index.ts', '/index.tsx', '/index.js'];
const NOT_CODE = /\.(?!ts$|tsx$|[mc]?js$|jsx$)[a-z][a-z0-9]*$/i;

/** Built, not kept: what goes into it is read from scripts/student-math/entry.mjs. */
const PACKED = 'supabase/functions/_shared/student-math.gen.js';
/** @type {Map<string, string[] | null>} */
const reached = new Map();
/** The files an import reaches: in door/ for one in data-api/, and in layer/app/ in the iPhone's pack (scripts/new-door.mjs).
    Null: it is of code, and there is none there. @param {string} root @param {string} asker @param {string} asked
    @param {{ isApp?: boolean, edits?: Record<string, string> }} [as] @returns {string[] | null} */
export function filesAt(root, asker, asked, { isApp = false, edits = {} } = {}) {
  if (!asked.startsWith('.')) return [];
  const added = Object.keys(edits).filter(file => !isThere(resolve(root, file)));
  const key = [root, asker, asked, isApp, ...added].join(' ');
  if (!reached.has(key)) reached.set(key, find(root, asker, asked, isApp, added));
  return reached.get(key) ?? null;
}

/** @param {string} root @param {string} asker @param {string} asked @param {boolean} isApp @param {string[]} added */
function find(root, asker, asked, isApp, added) {
  const path = relative(root, resolve(root, dirname(asker), asked.split('?')[0] ?? ''));
  if (path === PACKED) return [];
  const isFile = (/** @type {string} */ file) => added.includes(file) || isThere(resolve(root, file));
  const found = path.includes('*')
    ? globSync(path, { cwd: root })
    : [path, path.replace(/\.js(x?)$/, '.ts$1')].flatMap(each => ENDINGS.map(ending => each + ending)).filter(isFile);
  const files = (path.includes('*') ? found : found.slice(0, 1))
    .map(file => twin(file, asker))
    .map(file => (isApp && isThere(resolve(root, inApp(file))) ? inApp(file) : file))
    .filter(file => CODE.test(file));
  return files.length || path.includes('*') || NOT_CODE.test(path) ? files : null;
}

const inApp = (/** @type {string} */ file) =>
  /^layer\/(?!app\/)/.test(file) ? file.replace('layer/', 'layer/app/') : file;
/** @param {string} file @param {string} asker */
function twin(file, asker) {
  const own = twinOf(resolve(ROOT, file), resolve(ROOT, asker));
  return own ? relative(ROOT, own) : file;
}
