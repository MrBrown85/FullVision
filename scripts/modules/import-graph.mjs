/* The import graph of the app's source files: which files a file imports, and every file it reaches. Used by
   scripts/modules/entry-checks.mjs and the test helpers (tests/helpers/entry-files.js, student-page-context.js); the
   site's own graph is Vite's. The scanner reads only declarations at the start of a line (`import … from '…'`,
   `import '…'`, `export … from '…'`), which is how every app module writes them; tests/import-graph.test.js checks it
   against a real parser for every app file. */
import { posix } from 'node:path';

// A type-only `import type { T } from '…'` is erased when the file is built, so it is no import here.
// `import x from '…'`, `import { a, b as c } from '…'`, `import * as x from '…'`, `import '…'`. The bindings hold
// only names, braces, commas, `*` and spaces, so `import(…)` and `import.meta` never match.
const IMPORT = /^[ \t]*import(?!\s+type\s*[{*])\s*(?:[\w$*{}\s,]+?\s*from\s*)?(['"])([^'"\n]+)\1/gm;
// `export * from '…'`, `export * as x from '…'`, `export { a, b as c } from '…'`.
const EXPORT_FROM =
  /^[ \t]*export(?!\s+type\s*[{*])\s*(?:\*(?:\s*as\s+[\w$]+)?|\{[\w$\s,]*\})\s*from\s*(['"])([^'"\n]+)\1/gm;

/** The specifiers `source` imports statically, in the order written. */
export function staticImports(source) {
  const found = [];
  for (const re of [IMPORT, EXPORT_FROM]) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(source))) found.push({ at: m.index, spec: m[2] });
  }
  return found.sort((a, b) => a.at - b.at).map(f => f.spec);
}

/** `spec`, imported by the file at `from` (an absolute address), as an absolute address; null for another site. */
export function resolveImport(spec, from) {
  if (/^(https?:)?\/\//.test(spec)) return null;
  if (spec.startsWith('/')) return posix.normalize(spec);
  if (spec.startsWith('./') || spec.startsWith('../')) return posix.normalize(posix.join(posix.dirname(from), spec));
  throw new Error(`${from} imports "${spec}": a module imports by a path starting ./, ../ or /`);
}

/** `entries` and every file they import, at any depth, each once: the entries in order, then what they reach, level
    by level. `read(address)` returns a file's text; an import of a file that is not there throws. */
export function moduleGraph(entries, read) {
  const seen = new Set();
  const order = [];
  let level = entries.slice();
  while (level.length) {
    const next = [];
    for (const url of level) {
      if (seen.has(url)) continue;
      seen.add(url);
      order.push(url);
      let text;
      try {
        text = read(url);
      } catch (e) {
        throw new Error(`${url}: cannot read it (${e.code || e.message})`, { cause: e });
      }
      for (const spec of staticImports(text)) {
        const dep = resolveImport(spec, url);
        if (dep && !seen.has(dep)) next.push(dep);
      }
    }
    level = next;
  }
  return order;
}
