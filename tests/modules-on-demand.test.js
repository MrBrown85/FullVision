/**
 * Files the router loads on demand becoming modules (scripts/modules/repo.mjs onDemandPages, convert.mjs
 * routerImportsText; docs/plans/es-modules-plan.md, slice 9). Each list in teacher/router.js's _onDemand is a page of
 * its own: the desktop's tags, then the list in the router's order. A converted file's "tag swap" is its line in
 * teacher/router-imports.js, `'/teacher/x.js': () => import('./x.js')`, which the router runs in place of a script
 * tag. The fixture repository is in memory, so each case shows the whole file.
 */
import { describe, expect, it } from 'vitest';
import { convert } from '../scripts/modules/convert.mjs';
import { proveFiles } from '../scripts/modules/prove.mjs';
import { overlay, readPages, routerImports } from '../scripts/modules/repo.mjs';

const memRepo = files => ({ root: '/nowhere', list: () => Object.keys(files), read: rel => files[rel] ?? null });

const ROUTER =
  "var Router = (function () {\n  var _onDemand = {\n    '/r': { page: 'PageR', scripts: ['/teacher/r-one.js', '/teacher/r-two.js'] },\n" +
  "    qr: { needs: ['qrcode'], scripts: ['/vendor/qrcode.js'] },\n  };\n  return { on: _onDemand };\n})();\n";
const IMPORTS =
  '// @ts-check\n/** @type {Record<string, () => Promise<unknown>>} */\nexport const RouterImports = {};\n\n' +
  'window.RouterImports = RouterImports; // bridge until teacher/router.js imports it\n';
const repoOf = (more = {}) =>
  memRepo({
    'teacher/app.html':
      '<!doctype html>\n<script type="module" src="/shared/html.js"></script>\n' +
      '<script type="module" src="/teacher/router-imports.js"></script>\n<script defer src="/teacher/router.js"></script>\n',
    'shared/html.js': 'export function esc(s) {\n  return s;\n}\n\nObject.assign(window, { esc });\n',
    'teacher/router-imports.js': IMPORTS,
    'teacher/router.js': ROUTER,
    'teacher/r-one.js': '(function () {\n  window.ROne = { go: () => esc("a") };\n})();\n',
    'teacher/r-two.js': '(function () {\n  window.PageR = { init: () => ROne.go() };\n})();\n',
    ...more,
  });
const BOTH = ['teacher/r-one.js', 'teacher/r-two.js'];

describe('a list the router loads on demand is a page of its own', () => {
  it('the desktop tags first, then the list in order, each a defer tag until it is a module', () => {
    const page = readPages(repoOf()).find(p => p.onDemand === '/r');
    expect(page.rel).toBe('teacher/router.js#/r');
    expect(page.tags.map(t => t.path)).toEqual([
      'shared/html.js',
      'teacher/router-imports.js',
      'teacher/router.js',
      'teacher/r-one.js',
      'teacher/r-two.js',
    ]);
    expect(page.tags.slice(3).map(t => t.attrs)).toEqual([
      { defer: '', src: '/teacher/r-one.js' },
      { defer: '', src: '/teacher/r-two.js' },
    ]);
  });
});

describe('converting the files of a list', () => {
  const repo = repoOf();
  const r = convert(repo, BOTH);

  it('converts them, with their lines in router-imports.js in the router order, and proves', () => {
    expect(r.ok).toBe(true);
    expect(r.edits.get('teacher/router-imports.js')).toBe(
      IMPORTS.replace(
        '{};',
        "{\n  '/teacher/r-one.js': () => import('./r-one.js'),\n  '/teacher/r-two.js': () => import('./r-two.js'),\n};",
      ),
    );
    expect(r.edits.has('teacher/app.html')).toBe(false);
    expect(proveFiles(repo, overlay(repo, r.edits), BOTH).ok).toBe(true);
  });

  it('a file later in the list imports from one earlier, and from a module of the page', () => {
    expect(r.edits.get('teacher/r-two.js')).toMatch(/^import \{ ROne \} from '\.\/r-one\.js';/);
    expect(r.edits.get('teacher/r-one.js')).toMatch(/^import \{ esc \} from '\.\.\/shared\/html\.js';/);
  });

  it('reads a name from a file later in the list as a global (LATE_READS_STAY_GLOBAL)', () => {
    const late = repoOf({
      'teacher/r-one.js': '(function () {\n  window.ROne = { go: () => PageR.init() };\n})();\n',
    });
    const rr = convert(late, BOTH);
    expect(rr.plans[0].late).toEqual([{ name: 'PageR', mod: 'teacher/r-two.js' }]);
    expect(proveFiles(late, overlay(late, rr.edits), BOTH).ok).toBe(true);
  });

  it('the router naming the file is no longer ON_DEMAND, and a file in no list still has no tag', () => {
    const lone = repoOf({ 'teacher/lone.js': '(function () {\n  window.Lone = 1;\n})();\n' });
    expect(convert(lone, ['teacher/lone.js']).plans[0].refusals.map(x => x.code)).toEqual(['NO_TAG']);
  });
});

describe('a file new since the old commit', () => {
  /* teacher/router-imports.js came in the same pull request as the first files it loads, so the old commit has no
     tag for it. A new module tag is not a tag the conversion changed; a new classic tag still is. */
  const old = repoOf();
  const html = old.read('teacher/app.html');
  const without = memRepo({
    ...Object.fromEntries(old.list().map(f => [f, old.read(f)])),
    'teacher/app.html': html.replace('<script type="module" src="/teacher/router-imports.js"></script>\n', ''),
    'teacher/router-imports.js': null,
  });
  const base = memRepo(
    Object.fromEntries(
      without
        .list()
        .filter(f => without.read(f) !== null)
        .map(f => [f, without.read(f)]),
    ),
  );
  const made = convert(old, BOTH).edits;
  const prove = page => {
    const edits = new Map(made);
    if (page) edits.set('teacher/app.html', page);
    const r = proveFiles(base, overlay(old, edits), BOTH);
    return r.ok ? 'PROVED' : r.lines.find(l => l.startsWith('NOT PROVED'));
  };

  it('its module tag is left out of the count', () => expect(prove()).toBe('PROVED'));
  it('the same file as a classic tag is not', () =>
    expect(
      prove(html.replace('type="module" src="/teacher/router-imports.js"', 'defer src="/teacher/router-imports.js"')),
    ).toBe('NOT PROVED: teacher/app.html has another number of script tags'));
});

describe('the proof and the reader catch a line that goes wrong', () => {
  const repo = repoOf();
  const made = convert(repo, BOTH).edits;
  const prove = text => {
    const edits = new Map(made);
    edits.set('teacher/router-imports.js', text);
    try {
      const p = proveFiles(repo, overlay(repo, edits), BOTH);
      return p.ok ? 'PROVED' : p.lines.find(l => l.startsWith('NOT PROVED'));
    } catch (e) {
      return e.message;
    }
  };

  it('passes as made', () => expect(prove(made.get('teacher/router-imports.js'))).toBe('PROVED'));
  it('a line for a converted file left out: its tag is still defer', () =>
    expect(prove(IMPORTS)).toMatch(/tag for teacher\/r-one.js changed other than defer to module|is not a module/));
  it('a key that names another file than its import()', () => {
    const wrong = made.get('teacher/router-imports.js').replace("import('./r-two.js')", "import('./r-one.js')");
    expect(prove(wrong)).toBe('teacher/router-imports.js: /teacher/r-two.js imports teacher/r-one.js');
  });
  it('an import() whose path is not a literal', () => {
    const computed = made.get('teacher/router-imports.js').replace("import('./r-two.js')", "import('./r-' + 'two.js')");
    expect(() => routerImports(memRepo({ 'teacher/router-imports.js': computed }))).toThrow(
      "teacher/router-imports.js: /teacher/r-two.js is not () => import('…') with a literal path",
    );
  });
});
