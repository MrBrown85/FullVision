// scripts/html-template-guard.mjs: new screen code builds its HTML with html`…` (shared/html.js, docs/screens.md),
// not with strings joined around esc() and put in innerHTML.
//
// An app file "builds HTML by hand" when it calls esc() (esc, _esc, or a member such as MC.esc), or puts anything
// but fixed text into innerHTML, outerHTML or insertAdjacentHTML. setHtml(el, html`…`) is the way instead.
//
// The files that did so when the rule began are listed in tests/html-template-baseline.json. The list only
// shrinks: a file not on it must follow the rule, and a listed file that no longer builds HTML by hand (or is
// gone) must come off it. Old files move over only when someone is working on them anyway; nobody rewrites one
// for its own sake. A file split out of a listed one may go on the list in the same pull request, with the reason
// (the code moved; it is not new).
//
//   node scripts/html-template-guard.mjs            report; exit 1 on a problem
//   node scripts/html-template-guard.mjs --update   drop listed files that no longer need it (never adds one)
//
// Its test is tests/html-template-guard.test.js.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';
import { simple as walkSimple } from 'acorn-walk';
import { DIRS, EXEMPT } from './typecheck-ratchet.mjs';
import { sourceTypeOf } from './source-type.mjs';
import { isCodeFile, readCode } from './source-code.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const BASELINE = 'tests/html-template-baseline.json';
// The file that defines esc and setHtml.
const OWN = new Set(['shared/html.js']);
const ESC_NAMES = new Set(['esc', '_esc']);

const propName = m =>
  m && m.type === 'MemberExpression' && !m.computed && m.property.type === 'Identifier' ? m.property.name : null;

// Fixed text: a string, or a template with no ${…}.
const isFixed = n =>
  (n.type === 'Literal' && typeof n.value === 'string') || (n.type === 'TemplateLiteral' && !n.expressions.length);

/** The ways a file builds HTML by hand, as "line: what" strings; empty when it follows the rule.
 * @param {string} src */
export function handBuilt(src) {
  const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: sourceTypeOf(src), locations: true });
  /** @type {string[]} */
  const out = [];
  const at = (n, what) => out.push(n.loc.start.line + ': ' + what);
  walkSimple(ast, {
    CallExpression(n) {
      const c = n.callee;
      const name = c.type === 'Identifier' ? c.name : propName(c);
      if (ESC_NAMES.has(name)) at(n, name + '()');
      else if (name === 'insertAdjacentHTML' && n.arguments[1] && !isFixed(n.arguments[1])) at(n, 'insertAdjacentHTML');
    },
    AssignmentExpression(n) {
      const p = propName(n.left);
      if ((p === 'innerHTML' || p === 'outerHTML') && !isFixed(n.right)) at(n, p + ' =');
    },
  });
  return out;
}

function walk(dir, out) {
  if (!fs.existsSync(path.join(ROOT, dir))) return;
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = dir + '/' + e.name;
    if (e.isDirectory()) {
      if (e.name !== 'node_modules' && !e.name.startsWith('.')) walk(rel, out);
    } else if (isCodeFile(e.name)) out.push(rel);
  }
}

/** Every app file the rule covers, as repo paths. */
export function appFiles() {
  /** @type {string[]} */
  const out = [];
  for (const d of DIRS) walk(d, out);
  return out.filter(f => !EXEMPT.some(re => re.test(f)) && !OWN.has(f)).sort();
}

export function readBaseline() {
  return /** @type {string[]} */ (JSON.parse(fs.readFileSync(path.join(ROOT, BASELINE), 'utf-8')).files);
}

/** { fresh: files that build HTML by hand and are not listed, with where; stale: listed files that no longer do } */
export function check(files = appFiles(), listed = readBaseline()) {
  const known = new Set(listed);
  const byHand = new Map();
  for (const f of files) {
    const found = handBuilt(readCode(path.join(ROOT, f)));
    if (found.length) byHand.set(f, found);
  }
  const fresh = [...byHand].filter(([f]) => !known.has(f)).map(([f, where]) => ({ file: f, where }));
  const stale = listed.filter(f => !byHand.has(f));
  return { fresh, stale, byHand };
}

function writeBaseline(files) {
  const doc = {
    note:
      'Files that built HTML by hand (esc() and innerHTML) when html`…` began (scripts/html-template-guard.mjs, ' +
      'docs/screens.md). Only shrinks: never add a file, except one split out of a listed file, with the reason in ' +
      'the pull request. Run node scripts/html-template-guard.mjs --update after moving a file over.',
    files: [...files].sort(),
  };
  fs.writeFileSync(path.join(ROOT, BASELINE), JSON.stringify(doc, null, 2) + '\n');
}

function main() {
  const { fresh, stale } = check();
  if (process.argv.includes('--update')) {
    const gone = new Set(stale);
    writeBaseline(readBaseline().filter(f => !gone.has(f)));
    console.log(`${BASELINE}: ${stale.length} file(s) taken off.`);
    if (!fresh.length) return;
  }
  for (const { file, where } of fresh) {
    console.log(`${file} builds HTML by hand (${where.slice(0, 3).join('; ')}).`);
  }
  if (fresh.length) {
    console.log(
      "\nBuild a screen's HTML with html`…` and put it in the page with setHtml(el, view) (shared/html.js, " +
        'docs/screens.md). Fixed text in innerHTML is fine.',
    );
  }
  if (stale.length && !process.argv.includes('--update')) {
    console.log(`\nNo longer build HTML by hand, so come off ${BASELINE} (run with --update):`);
    for (const f of stale) console.log('  ' + f);
  }
  if (fresh.length || (stale.length && !process.argv.includes('--update'))) process.exitCode = 1;
  else console.log('html template guard ok.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
