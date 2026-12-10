/**
 * The build's modulepreload list (scripts/modulepreload.mjs; docs/plans/es-modules-plan.md, slice 10) and the
 * service worker's walk of the same import graph (scripts/sw-precache.mjs). A module whose import the browser
 * finds late is fetched one level at a time; one the worker did not save fails as a whole offline. These fail when
 * the scanner misses an import a real parser sees, when a page's list leaves out a module it runs, or when the
 * precache list leaves out a file a module imports.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';
import {
  moduleGraph,
  moduleTags,
  resolveImport,
  staticImports,
  withModulePreloads,
} from '../scripts/modulepreload.mjs';
import { fullUrls } from '../scripts/sw-precache.mjs';
import { sourceTypeOf } from '../scripts/source-type.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const readRoot = url => readFileSync(join(root, url), 'utf-8');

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
    expect(resolveImport('../shared/html.js', '/teacher/a.js')).toBe('/shared/html.js');
    expect(resolveImport('/s/x.js', '/teacher/a.js')).toBe('/s/x.js');
    expect(resolveImport('https://cdn.example/x.js', '/shared/a.js')).toBe(null);
  });

  it('refuses a bare name, which a browser cannot load without an import map', () => {
    expect(() => resolveImport('lodash', '/shared/a.js')).toThrow(/imports "lodash"/);
  });
});

describe('moduleTags', () => {
  it('reads module tags only, in page order, against the page folder', () => {
    const html = [
      '<script src="../shared/classic.js"></script>',
      '<script type="module" src="../shared/html.js"></script>',
      '<script defer src="/shared/deferred.js"></script>',
      '<script nonce="n" type="module" src="/shared/abs.js"></script>',
      '<script type="module" src="https://cdn.example/x.js"></script>',
      '<script type="module">inline()</script>',
    ].join('\n');
    expect(moduleTags(html, 'teacher-mobile/index.html')).toEqual(['/shared/html.js', '/shared/abs.js']);
    expect(moduleTags('<script type="module" src="shared/html.js"></script>', 'login.html')).toEqual([
      '/shared/html.js',
    ]);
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

describe('withModulePreloads', () => {
  const site = {
    '/shared/html.js': 'export function esc() {}',
    '/teacher/strip.js': "import { esc } from '../shared/html.js';\nimport { deep } from './deep.js';",
    '/teacher/deep.js': 'export const deep = 1;',
  };
  const page = [
    '<!doctype html>',
    '<html>',
    '  <head>',
    '    <title>x</title>',
    '    <script type="module" src="/teacher/strip.js"></script>',
    '  </head>',
    '  <body>',
    '    <script type="module" src="../shared/html.js"></script>',
    '  </body>',
    '</html>',
  ].join('\n');

  it('lists every module the page runs, tags and imports, before </head>', () => {
    const out = withModulePreloads(page, 'teacher/app.html', files(site));
    const head = out.slice(0, out.indexOf('</head>'));
    expect([...head.matchAll(/<link rel="modulepreload" href="([^"]+)" \/>/g)].map(m => m[1])).toEqual([
      '/teacher/strip.js',
      '/shared/html.js',
      '/teacher/deep.js',
    ]);
    expect(out).toContain('    <link rel="modulepreload" href="/teacher/deep.js" />\n  </head>');
    expect(out.replace(/ *<!-- modulepreload[^\n]*\n|  *<link rel="modulepreload"[^\n]*\n/g, '')).toBe(page);
  });

  it('leaves a page with no module tag as it is, and refuses to list a page twice', () => {
    const classic = '<html><head></head><body><script src="/a.js"></script></body></html>';
    expect(withModulePreloads(classic, 'x.html', files({}))).toBe(classic);
    const once = withModulePreloads(page, 'teacher/app.html', files(site));
    expect(() => withModulePreloads(once, 'teacher/app.html', files(site))).toThrow(/already/);
  });
});

/** Every app file, as paths from the root. */
function appFiles() {
  const out = [];
  const walk = dir => {
    for (const name of readdirSync(join(root, dir))) {
      const rel = dir + '/' + name;
      if (statSync(join(root, rel)).isDirectory()) walk(rel);
      else if (name.endsWith('.js')) out.push(rel);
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
        const ast = acorn.parse(text, { ecmaVersion: 'latest', sourceType: 'module' });
        want = ast.body
          .filter(n => /^(ImportDeclaration|ExportAllDeclaration|ExportNamedDeclaration)$/.test(n.type) && n.source)
          .map(n => n.source.value);
      }
      const got = staticImports(text);
      if (JSON.stringify(got) !== JSON.stringify(want)) wrong.push(`${rel}: found ${got}, parser ${want}`);
    }
    expect(wrong).toEqual([]);
  });

  for (const page of ['login.html', 'teacher/app.html', 'teacher-mobile/index.html', 's/index.html']) {
    it(page + ': the list names every module the page runs and every file they import', () => {
      const html = readRoot(page);
      const out = withModulePreloads(html, page, url => readRoot(url.slice(1)));
      const listed = [...out.matchAll(/<link rel="modulepreload" href="([^"]+)" \/>/g)].map(m => m[1]);
      const tags = moduleTags(html, page);
      expect(tags.length).toBeGreaterThan(0);
      expect(listed).toEqual(moduleGraph(tags, url => readRoot(url.slice(1))));
      for (const url of listed) expect(() => readRoot(url.slice(1)), url).not.toThrow();
    });
  }
});

describe('the precache list walks the same graph', () => {
  it('adds a file only an import reaches, at any depth', () => {
    const site = {
      'login.html': '<script type="module" src="shared/entry.js"></script>',
      'teacher/app.html': '<script src="/shared/classic.js"></script>',
      'teacher-mobile/index.html': '',
      'shared/entry.js': "import { a } from './a.js';",
      'shared/a.js': "import { b } from '../teacher/b.js';",
      'teacher/b.js': 'export const b = 1;',
      'shared/classic.js': 'window.c = 1;',
    };
    const sw = "const PRECACHE_URLS = [\n  '/',\n  '/shared/lazy.js',\n];";
    const urls = fullUrls(sw, files(site));
    expect(urls).toEqual([
      '/',
      '/shared/lazy.js',
      '/shared/entry.js',
      '/shared/classic.js',
      '/shared/a.js',
      '/teacher/b.js',
    ]);
  });

  it('covers every file the real pages reach by import', () => {
    const sw = readRoot('sw.js');
    const urls = new Set(fullUrls(sw, readRoot));
    for (const page of ['login.html', 'teacher/app.html', 'teacher-mobile/index.html']) {
      const reached = moduleGraph(moduleTags(readRoot(page), page), url => readRoot(url.slice(1)));
      expect(
        reached.filter(url => !urls.has(url)),
        page,
      ).toEqual([]);
    }
  });
});
