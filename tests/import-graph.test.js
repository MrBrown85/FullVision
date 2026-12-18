/**
 * The app's import graph, as the import checks and the test helpers read it (scripts/modules/import-graph.mjs). These
 * fail when the scanner misses an import a real parser sees.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';
import { moduleGraph, resolveImport, staticImports } from '../scripts/modules/import-graph.mjs';
import { codeOf } from '../scripts/source-code.mjs';
import { sourceTypeOf } from '../scripts/source-type.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** A reader over an object of address → text, like the built site. */
const files = map => url => {
  if (!(url in map)) throw Object.assign(new Error('not found: ' + url), { code: 'ENOENT' });
  return map[url];
};

describe('staticImports', () => {
  it('finds every way a module imports or re-exports another, in order', () => {
    const src = [
      "import { esc } from './html.js';",
      "import Default from '../shared/a.js';",
      'import * as all from "./b.js";',
      "import './c.js';",
      'import {',
      '  one,',
      '  two as three,',
      "} from './d.js';",
      "export * from './e.js';",
      "export * as ns from './f.js';",
      "export { g, h as i } from './g.js';",
      "import Def, { named } from '/shared/h.js';",
    ].join('\n');
    expect(staticImports(src)).toEqual([
      './html.js',
      '../shared/a.js',
      './b.js',
      './c.js',
      './d.js',
      './e.js',
      './f.js',
      './g.js',
      '/shared/h.js',
    ]);
  });

  it('skips dynamic imports, import.meta, plain exports and imports in comments', () => {
    const src = [
      "// import { x } from './commented.js';",
      "/* import y from './block.js'; */",
      " * import z from './jsdoc.js';",
      "const lib = await import('./lazy.js');",
      'import(LIBRARY_URL).then(go);',
      'const here = import.meta.url;',
      'export const A = 1;',
      'export { A as B };',
      'var s = \'import q from "./in-string.js"\';',
    ].join('\n');
    expect(staticImports(src)).toEqual([]);
  });
});

describe('resolveImport', () => {
  it('resolves ./, ../ and / against the importing file, and leaves other sites alone', () => {
    expect(resolveImport('./html.js', '/shared/a.js')).toBe('/shared/html.js');
    expect(resolveImport('../shared/html.ts', '/teacher/a.js')).toBe('/shared/html.ts');
    expect(resolveImport('/s/x.js', '/teacher/a.js')).toBe('/s/x.js');
    expect(resolveImport('https://cdn.example/x.js', '/shared/a.js')).toBe(null);
  });

  it('refuses a bare name, which a browser cannot load without an import map', () => {
    expect(() => resolveImport('lodash', '/shared/a.js')).toThrow(/imports "lodash"/);
  });
});

describe('moduleGraph', () => {
  const site = {
    '/p/a.js': "import { b } from './b.js';\nimport { c } from '../q/c.js';",
    '/p/b.js': "import { d } from '/q/d.js';\nexport const b = 1;",
    '/q/c.js': "import { a } from '../p/a.js';\nimport { d } from './d.js';", // a cycle back to a
    '/q/d.js': 'export const d = 1;',
    '/p/lone.js': 'window.x = 1;',
  };

  it('reaches every file at any depth, each once, entries first, through a cycle', () => {
    expect(moduleGraph(['/p/a.js', '/p/lone.js'], files(site))).toEqual([
      '/p/a.js',
      '/p/lone.js',
      '/p/b.js',
      '/q/c.js',
      '/q/d.js',
    ]);
  });

  it('throws on an import of a file that is not there', () => {
    expect(() => moduleGraph(['/p/x.js'], files({ '/p/x.js': "import './gone.js';" }))).toThrow(/\/p\/gone\.js/);
  });
});

/** Every app file, as paths from the root. */
function appFiles() {
  const out = [];
  const walk = dir => {
    for (const name of readdirSync(join(root, dir))) {
      const rel = dir + '/' + name;
      if (statSync(join(root, rel)).isDirectory()) walk(rel);
      else if (/\.(js|ts)$/.test(name) && !name.endsWith('.d.ts')) out.push(rel);
    }
  };
  for (const dir of ['shared', 'teacher', 'teacher-mobile', 's']) walk(dir);
  return out;
}

describe('the real app', () => {
  it('the scanner finds exactly the static imports a parser finds, in every app file', () => {
    const wrong = [];
    for (const rel of appFiles()) {
      const text = readFileSync(join(root, rel), 'utf-8');
      let want = [];
      if (sourceTypeOf(text) === 'module') {
        const ast = acorn.parse(codeOf(rel, text), { ecmaVersion: 'latest', sourceType: 'module' });
        want = ast.body
          .filter(n => /^(ImportDeclaration|ExportAllDeclaration|ExportNamedDeclaration)$/.test(n.type) && n.source)
          .map(n => n.source.value);
      }
      const got = staticImports(text);
      if (JSON.stringify(got) !== JSON.stringify(want)) wrong.push(`${rel}: found ${got}, parser ${want}`);
    }
    expect(wrong).toEqual([]);
  });
});
