/* The text of an app file, for a test that reads the file or runs it itself. A classic script comes back as it is. A module comes back
   with its import statements and export words taken out, one blank line left for each line removed so line numbers
   hold. That is safe while every import is also a global, which the bridge keeps true. The getter-and-setter bridge
   (`Object.defineProperties(window, { X: { get, set } })`) is
   blanked too: run as a classic script, the file's `var X` is the global already, which is what the getter and
   setter stand in for, and defining them over that var would throw. */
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

/* A module's own top-level `const` and `let`, made `var`: run as a classic script, each is then a global, as its
   functions are, and the file can be run again. `{ own: true }` leaves them as they are written. */
function topLevelVars(text) {
  let out = text;
  for (const st of acorn.parse(text, { ecmaVersion: 'latest', sourceType: 'module' }).body) {
    const d = st.type === 'ExportNamedDeclaration' ? st.declaration : st;
    if (d?.type === 'VariableDeclaration')
      out = out.slice(0, d.start) + 'var'.padEnd(d.kind.length) + out.slice(d.start + d.kind.length);
  }
  return out;
}

export function appSource(file, { own = false } = {}) {
  const text = readApp(file);
  if (sourceTypeOf(text) === 'script') return text;
  let out = own ? text : topLevelVars(text);
  for (const [start, end] of sharedBridges(text).reverse())
    out = out.slice(0, start) + blank(out.slice(start, end)) + out.slice(end);
  return out
    .replace(/^import\s[^;]*?\sfrom\s+['"][^'"]+['"];?[ \t]*$/gm, blank)
    .replace(/^import\s+['"][^'"]+['"];?[ \t]*$/gm, blank)
    .replace(/^export\s*\{[^}]*\}(?:\s*from\s*['"][^'"]+['"])?;?[ \t]*$/gm, blank)
    .replace(/^export\s+(?:default\s+)?/gm, '');
}
