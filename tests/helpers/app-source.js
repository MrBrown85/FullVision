/* The text of an app file, for a test that reads the file or runs it itself
   (docs/plans/es-modules-plan.md, "The Bridge", rule 4). A classic script comes back as it is. A module comes back
   with its import statements and export words taken out, one blank line left for each line removed so line numbers
   hold. That is safe while every import is also a global, which the bridge keeps true. The getter-and-setter bridge
   (`Object.defineProperties(window, { X: { get, set } })`) is
   blanked too: run as a classic script, the file's `var X` is the global already, which is what the getter and
   setter stand in for, and defining them over that var would throw. */
import './page-names.js'; // what a file run as text would import is a global here
import { readFileSync } from 'node:fs';
import * as acorn from 'acorn';
import { sourceTypeOf } from '../../scripts/source-type.mjs';
import { codeOf } from '../../scripts/source-code.mjs';

/* A .ts file's text with its types blanked (positions hold), so it runs as JavaScript. */
const readApp = file => codeOf(String(file), readFileSync(file, 'utf-8'));

const blank = text => text.replace(/[^\n]/g, '');
const WINDOW = new Set(['window', 'globalThis', 'self']);

/* The top-level `Object.defineProperties(window, …);` statements of a module, as [start, end]. */
function sharedBridges(text) {
  if (!text.includes('Object.defineProperties(')) return [];
  const ast = acorn.parse(text, { ecmaVersion: 'latest', sourceType: 'module' });
  return ast.body
    .filter(st => {
      const e = st.type === 'ExpressionStatement' ? st.expression : null;
      return (
        e &&
        e.type === 'CallExpression' &&
        e.callee.type === 'MemberExpression' &&
        e.callee.object.name === 'Object' &&
        e.callee.property.name === 'defineProperties' &&
        e.arguments[0] &&
        e.arguments[0].type === 'Identifier' &&
        WINDOW.has(e.arguments[0].name)
      );
    })
    .map(st => [st.start, st.end]);
}

export function appSource(file) {
  const text = readApp(file);
  if (sourceTypeOf(text) === 'script') return text;
  let out = text;
  for (const [start, end] of sharedBridges(text).reverse())
    out = out.slice(0, start) + blank(out.slice(start, end)) + out.slice(end);
  return out
    .replace(/^import\s[^;]*?\sfrom\s+['"][^'"]+['"];?[ \t]*$/gm, blank)
    .replace(/^import\s+['"][^'"]+['"];?[ \t]*$/gm, blank)
    .replace(/^export\s*\{[^}]*\}(?:\s*from\s*['"][^'"]+['"])?;?[ \t]*$/gm, blank)
    .replace(/^export\s+(?:default\s+)?/gm, '');
}

/* An app file's text to run again in the global scope (runInThisContext), for a test that starts a page fresh.
   A classic script comes back as it is. A module's text (appSource) is wrapped in a block on its own first and last
   lines, so its top-level const and let belong to the block: a second run does not clash with the first, and its
   bridge lines put the fresh objects on window, as running the classic script again did. */
export function appScript(file) {
  const text = appSource(file);
  return sourceTypeOf(readApp(file)) === 'script' ? text : '{' + text + '\n}';
}
