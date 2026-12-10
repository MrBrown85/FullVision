// scripts/modules/declarations.mjs: a file's types/globals/ declaration, pointed at the module (docs/plans/
// es-modules-plan.md, "The Bridge", rule 3, as the pilot rewrote types/globals/teacher/dash-bulletins-strip.d.ts).
// Each bridged name becomes `declare var X: typeof import('…').X;`, and what the file said about X before (a
// `declare var X: any`, an `interface Window` member, however many lines) goes. Every other declaration stays.
import { dtsOf, importPath } from './repo.mjs';

/* The file cut into top-level pieces: each statement with the comments above it and a comment after it on its
   line. A statement ends at `;` with no bracket open, or at the `}` that closes an interface or namespace. */
export function pieces(text, depth0 = 0) {
  const out = [];
  let start = 0;
  let depth = depth0;
  let block = false; // a statement that ends at its closing brace
  let begun = false;
  const close = end => {
    const eol = text.indexOf('\n', end);
    const rest = text.slice(end, eol < 0 ? text.length : eol);
    const to = /^\s*(\/\/.*)?$/.test(rest) ? (eol < 0 ? text.length : eol + 1) : end;
    out.push(text.slice(start, to));
    start = to;
    begun = false;
    return to;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (text.startsWith('//', i)) i = text.indexOf('\n', i) < 0 ? text.length : text.indexOf('\n', i);
    else if (text.startsWith('/*', i)) i = text.indexOf('*/', i) + 1;
    else if (c === "'" || c === '"' || c === '`') i = text.indexOf(c, i + 1);
    else if (/\s/.test(c)) continue;
    else {
      if (!begun && depth === depth0) {
        begun = true;
        block = /^(?:declare\s+)?(?:interface|namespace|module|global)\b/.test(text.slice(i));
      }
      if ('{(['.includes(c)) depth++;
      else if ('})]'.includes(c)) {
        depth--;
        if (depth === depth0 && block && c === '}') i = close(i + 1) - 1;
      } else if (c === ';' && depth === depth0) i = close(i + 1) - 1;
    }
  }
  if (text.slice(start).trim()) out.push(text.slice(start));
  return out;
}

const code = piece => piece.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '').trim();

/** Takes out what `piece` says about the names; null when nothing of it is left. */
function without(piece, names) {
  const c = code(piece);
  const declared = /^declare\s+(?:var|let|const|function)\s+([\w$]+)/.exec(c);
  if (declared) return names.has(declared[1]) ? null : piece;
  const win = /^interface\s+Window\s*\{/.exec(c);
  if (!win) return piece;
  const open = piece.indexOf('{', piece.indexOf('interface')) + 1;
  const end = piece.lastIndexOf('}');
  const members = pieces(piece.slice(open, end).replace(/^\n/, ''));
  const kept = members.filter(m => !names.has((/^([\w$]+)\??\s*[:(]/.exec(code(m)) || [])[1]));
  if (!kept.some(m => code(m))) return null;
  return piece.slice(0, open) + '\n' + kept.join('') + piece.slice(end);
}

/** Another file's declarations with what they say about `names` taken out (a `declare` line, an `interface Window`
    member, with the comments above it), every other line kept as it was: rule 2 (rules.mjs, DECLARATION_MOVES). */
export function withoutNames(text, names) {
  return pieces(text)
    .map(p => without(p, names))
    .filter(p => p !== null)
    .join('');
}

/** The globals a declaration file declares: `declare var|let|const|function|class X`, and each member of an
    `interface Window`, inside `declare global { … }` too. */
export function declaredNames(text) {
  const names = new Set();
  const look = body => {
    for (const p of pieces(body)) {
      const c = code(p);
      const declared = /^declare\s+(?:var|let|const|function|class)\s+([\w$]+)/.exec(c);
      if (declared) names.add(declared[1]);
      else if (/^interface\s+Window\s*\{/.test(c)) {
        const inner = c.slice(c.indexOf('{') + 1, c.lastIndexOf('}'));
        for (const m of pieces(inner)) {
          const name = (/^(?:readonly\s+)?([\w$]+)\??\s*[:(]/.exec(code(m)) || [])[1];
          if (name) names.add(name);
        }
      } else if (/^declare\s+global\s*\{/.test(c)) look(c.slice(c.indexOf('{') + 1, c.lastIndexOf('}')));
    }
  };
  look(text);
  return names;
}

/** The new declaration file for `rel`, given the old one (or null) and the names on its bridge. */
export function declarationText(rel, old, bridge) {
  const from = importPath(dtsOf(rel), rel);
  const head =
    `// What ${rel} sets for other files to use through its bridge, as the type check sees it: the module's own\n` +
    `// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.\n`;
  const lines = bridge.map(n => `declare var ${n}: typeof import('${from}').${n};\n`);
  const names = new Set(bridge);
  const body = (old || '').replace(/^\/\/ What .*\n/, '');
  const kept = pieces(body)
    .map(p => without(p, names))
    .filter(p => p !== null)
    .join('')
    .trim();
  return head + lines.join('') + (kept ? '\n' + kept + '\n' : '');
}
