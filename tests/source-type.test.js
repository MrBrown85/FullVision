// The tools that read app files read a module as a module (docs/plans/es-modules-plan.md, slice 1),
// and the test helpers hand a module's text and exports to the tests that need them.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { sourceTypeOf } from '../scripts/source-type.mjs';
import { parse, countLoadChecks, countVar } from '../scripts/debt-counts.mjs';
import { longFunctions } from '../scripts/size-limits.mjs';
import { analyzeSource } from '../scripts/split/analyze.mjs';
import { pageGlobals, definedBy } from '../scripts/lint-globals.mjs';
import { appSource } from './helpers/app-source.js';

const BRIDGE = 'tests/fixtures/modules/bridge.js';
const bridge = readFileSync(BRIDGE, 'utf-8');

describe('sourceTypeOf', () => {
  it('calls a file with import or export a module, and every other file a classic script', () => {
    expect(sourceTypeOf(bridge)).toBe('module');
    expect(sourceTypeOf('export function f() {}\n')).toBe('module');
    expect(sourceTypeOf('window.X = (function () { return {}; })();\n')).toBe('script');
  });

  it('is not fooled by the words in a comment, a string or a dynamic import', () => {
    expect(sourceTypeOf('/*\nexport the grades\nimport the roster\n*/\nvar a = 1;\n')).toBe('script');
    expect(sourceTypeOf("import('./later.js').then(function () {});\n")).toBe('script');
  });

  it('reads the classic app files as classic scripts and the pilot files (slice 2) as modules', () => {
    const files = ['shared/sentry-init.js', 'shared/motion-safety.js', 'shared/device.js'];
    for (const f of files) expect(sourceTypeOf(readFileSync(f, 'utf-8')), f).toBe('script');
    for (const f of [
      'shared/html.ts',
      'teacher/dash-bulletins-strip.ts',
      'shared/calc.ts',
      'shared/constants.ts',
      's/student.ts',
      'shared/data.ts',
      'teacher-mobile/shell.ts',
      'teacher/router.ts',
    ])
      expect(sourceTypeOf(readFileSync(f, 'utf-8')), f).toBe('module');
  });
});

describe('the tools on a small module', () => {
  it('debt counts: parse it, count a load check only for a name the file does not import, count var', () => {
    const ast = parse(bridge);
    expect(ast.sourceType).toBe('module');
    expect(countLoadChecks(ast)).toBe(1); // NotLoadedYet; `twice` is imported
    expect(countVar(ast)).toBeGreaterThan(0);
  });

  it('size limits: finds a long function inside a module', () => {
    expect(Object.keys(longFunctions(bridge, 3)).length).toBeGreaterThan(0);
  });

  it('split tools: study its statements', () => {
    // A module made of one closure (export const Doubler = (function () { … })()) is studied as one, like a
    // classic page file (slice 3: cut.mjs cuts it); the import is not a global it reads.
    const study = analyzeSource(bridge, BRIDGE);
    expect(study.closure.name).toBe('Doubler');
    expect(Object.keys(study.names)).toEqual(['run']);
    expect(study.globalsRead).toEqual(['NotLoadedYet', 'window']);
    // A module of plain top-level code: the import counts as a name the file has.
    const plain = analyzeSource(
      "import { twice } from './helper.js';\nexport function four() {\n  return twice(2);\n}\n",
    );
    expect(Object.keys(plain.names)).toEqual(['twice', 'four']);
    expect(plain.globalsRead).toEqual([]);
  });

  it('globals lint: a module offers the page only what it puts on window', () => {
    pageGlobals(process.cwd()); // sets the folder definedBy reads from
    expect(definedBy(BRIDGE)).toEqual(['Doubler']);
  });

  it('globals lint: a bridge of plain functions, Object.assign(window, { … }), offers each name', () => {
    pageGlobals(process.cwd());
    expect(definedBy('shared/html.ts').sort()).toEqual(['ICON16_GRIP', 'esc', 'html', 'icon16', 'raw', 'setHtml']);
    expect(definedBy('teacher/dash-bulletins-strip.ts')).toEqual(['DashBulletinsStrip']);
  });
});

describe('appSource', () => {
  it('gives a classic script back untouched', () => {
    expect(appSource('shared/sentry-init.js')).toBe(readFileSync('shared/sentry-init.js', 'utf-8'));
  });

  it('takes the import lines and export words out of a module, keeping its line numbers', () => {
    const text = appSource(BRIDGE);
    expect(text).not.toMatch(/^\s*import\b/m);
    expect(text).not.toMatch(/^\s*export\b/m);
    expect(text.split('\n').length).toBe(bridge.split('\n').length);
    expect(text).toContain('const Doubler = (function () {');
  });

  it('gives text that runs where the imports are already globals', () => {
    const win = { twice: n => n * 2 };
    win.window = win;
    runInNewContext(appSource(BRIDGE), win);
    expect(win.Doubler.run(4)).toBe(8);
  });
});

describe('loadModule', () => {
  it('imports a module for real: its imports resolve, its bridge sets the global, and it returns its exports', async () => {
    const mod = await loadModule(BRIDGE);
    expect(mod.Doubler.run(5)).toBe(10);
    expect(globalThis.Doubler).toBe(mod.Doubler);
  });

  it('tests/setup.js imports the pilot modules: the globals every classic file reads are their exports', async () => {
    const html = await loadModule('shared/html.ts');
    expect(globalThis.esc).toBe(html.esc);
    expect(globalThis.icon16).toBe(html.icon16);
    expect(globalThis.ICON16_GRIP).toBe(html.ICON16_GRIP);
    const strip = await loadModule('teacher/dash-bulletins-strip.ts');
    expect(globalThis.DashBulletinsStrip).toBe(strip.DashBulletinsStrip);
  });
});
