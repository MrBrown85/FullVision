// What is live: every file the live builds are made from (FV_LAYER=new), found by following their imports from where each
// starts. Nothing is built, so it takes a second or two.
//   the computer app and its worker, the phone page, the student page    vite.app.config.mjs, vite.config.mjs
//   the teacher's iPhone pack                                            scripts/build-teacher-pack.mjs
//   the student math student-submit is given, and the edge functions     scripts/build-student-math.mjs, supabase/functions
import { existsSync, globSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { parseSync } from '@babel/core';
import { twinOf } from '../new-door.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const PACK = 'scripts/build-teacher-pack.mjs';
const CODE = /\.(?:[mc]?js|tsx?)$/;

/** @typedef {{ from: string, names: string[] }} Import `names`: '*' is all of it, and none is only loading it. */
/** @typedef {{ file: string, text: string, tree: any, imports: Import[] }} Source */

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

/** @param {any} tree @returns {Import[]} */
function importsOf(tree) {
  /** @type {Import[]} */
  const found = [];
  walk(tree, node => {
    if (/^(?:Import|ExportNamed|ExportAll)Declaration$/.test(node.type) && node.source) {
      const names = namesIn(node);
      if (names) found.push({ from: node.source.value, names });
    }
    const asked = node.type === 'ImportExpression' ? node.source : node.callee?.type === 'Import' && node.arguments[0];
    if (asked?.type === 'StringLiteral') found.push({ from: asked.value, names: ['*'] });
    // import.meta.glob('../../features/*/mac/rules.ts')
    if (node.callee?.property?.name === 'glob' && node.callee.object.type === 'MetaProperty')
      found.push({ from: node.arguments[0].value, names: ['*'] });
  });
  return found;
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
const isThere = once((/** @type {string} */ path) => existsSync(path));

/** @type {Map<string, Source>} */
const parsed = new Map();
/** @param {string} root @param {string} file @param {Record<string, string>} edits @returns {Source} */
function sourceOf(root, file, edits) {
  const text = edits[file] ?? readOnce(resolve(root, file));
  const had = parsed.get(file);
  if (had?.text === text) return had;
  const tree = parse(text, file);
  const source = { file, text, tree, imports: importsOf(tree) };
  parsed.set(file, source);
  return source;
}

/** Every live file, parsed. `root`: a copy of the repo. `edits`: files as they would be, for a test.
    @param {string} [root] @param {Record<string, string>} [edits] @returns {Map<string, Source>} by its path from `root` */
export function liveFiles(root = ROOT, edits = {}) {
  /** @type {Map<string, Source>} */
  const read = new Map();
  for (const { from, isApp = false } of startsOf(root)) {
    const waiting = [...from];
    const seen = new Set(waiting);
    if (!waiting.length) throw new Error(`No files to start from: has ${PACK} changed?`);
    for (let file = waiting.pop(); file; file = waiting.pop()) {
      const source = sourceOf(root, file, edits);
      read.set(file, source);
      for (const each of source.imports)
        for (const next of filesAt(root, file, each.from, { isApp, edits })) {
          if (!seen.has(next)) waiting.push(next);
          seen.add(next);
        }
    }
  }
  return read;
}

/** The files an import reaches: in door/ for one in data-api/, and in layer/app/ in the iPhone's pack (scripts/new-door.mjs).
    @param {string} root @param {string} asker @param {string} asked
    @param {{ isApp?: boolean, edits?: Record<string, string> }} [as] */
export function filesAt(root, asker, asked, { isApp = false, edits = {} } = {}) {
  if (!asked.startsWith('.')) return [];
  const path = relative(root, resolve(root, dirname(asker), asked.split('?')[0] ?? ''));
  return (path.includes('*') ? globSync(path, { cwd: root }) : [path])
    .map(file => twin(file, asker))
    .map(file => (isApp && isThere(resolve(root, inApp(file))) ? inApp(file) : file))
    .filter(file => CODE.test(file) && (file in edits || isThere(resolve(root, file))));
}

const inApp = (/** @type {string} */ file) =>
  /^layer\/(?!app\/)/.test(file) ? file.replace('layer/', 'layer/app/') : file;
/** @param {string} file @param {string} asker */
function twin(file, asker) {
  const own = twinOf(resolve(ROOT, file), resolve(ROOT, asker));
  return own ? relative(ROOT, own) : file;
}
