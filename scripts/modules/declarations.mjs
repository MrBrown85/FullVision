// scripts/modules/declarations.mjs: the globals a types/globals/ file declares.

/* The file cut into top-level pieces: each statement with the comments above it and a comment after it on its
   line. A statement ends at `;` with no bracket open, or at the `}` that closes an interface or namespace. */
function pieces(text, depth0 = 0) {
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
