/**
 * Rule TEST_SEAMS (scripts/modules/rules.mjs): a name a test replaces on the global object (`globalThis.getScores =
 * stub`) becomes SHARED_VARIABLES's getter and setter on window when its file becomes a module, a function as well as a var. The
 * setter sets the module's own binding, so the stub reaches (a) the module's own calls, (b) a module that reads the
 * name and (c) a classic file, as it reached all three when every file was classic; setting the original back
 * restores all three. The data layer's tests stub its functions this way (tests/mobile-grade.test.js and 50 more).
 *
 * Four parts: readers.mjs testSets finds the names; the converter writes the bridge and proves it; the proof refuses
 * a bridge that leaves a tested name off, adds one nobody sets, or an import of one; and the stub reaches the same
 * callers through the modules as through today's globals, where a plain copy on window would not.
 */
import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';
import { convert } from '../scripts/modules/convert.mjs';
import { proveFiles } from '../scripts/modules/prove.mjs';
import { overlay } from '../scripts/modules/repo.mjs';
import { testSets } from '../scripts/modules/readers.mjs';

const memRepo = files => ({ root: '/nowhere', list: () => Object.keys(files), read: rel => files[rel] ?? null });
const page = srcs =>
  '<!doctype html>\n<html><body>\n' +
  srcs.map(s => `<script defer src="/${s}"></script>\n`).join('') +
  '</body></html>\n';

/* The data layer in small: a reader a test stubs (getScores), a function of the same file that calls it, a file that
   becomes a module beside it and calls it, and a classic file that calls it. Each fixture has its own names (`p`),
   because a module's getter and setter stay on the test's global once defined. */
const rowsJs = p =>
  `// @ts-check\n/* Rows. */\nfunction ${p}Rows(cid) {\n  return ['real ' + cid];\n}\n\n` +
  `function ${p}Count(cid) {\n  return ${p}Rows(cid).length + ':' + ${p}Rows(cid)[0];\n}\n`;
const useJs = p => `// @ts-check\n/* Use. */\nfunction ${p}First(cid) {\n  return ${p}Rows(cid)[0];\n}\n`;
const oldJs = p => `// @ts-check\nwindow.${p}Old = { first: cid => ${p}Rows(cid)[0] };\n`;
const stubTest = p =>
  `import { it } from 'vitest';\nit('stubs', () => {\n  globalThis.${p}Rows = () => ['stub'];\n});\n`;

const fixture = (p, extra = {}) =>
  memRepo({
    'teacher/app.html': page(['shared/rows.js', 'shared/use.js', 'teacher/old.js']),
    'shared/rows.js': rowsJs(p),
    'shared/use.js': useJs(p),
    'teacher/old.js': oldJs(p),
    'tests/setup.js': "// setup\nload('shared/rows.js');\nload('shared/use.js');\nload('teacher/old.js');\n",
    'tests/rows.test.js': stubTest(p),
    ...extra,
  });
const BOTH = ['shared/rows.js', 'shared/use.js'];

const proof = (repo, edits, rels) => {
  const r = proveFiles(repo, overlay(repo, edits), rels);
  return r.ok ? 'PROVED' : r.lines.find(l => l.startsWith('NOT PROVED'));
};

describe('readers.mjs testSets: the names a test sets on the global object', () => {
  const sets = src => [...testSets(memRepo({ 'tests/a.test.js': src })).keys()].sort();

  it('reads a bare set, a window or globalThis set, spyOn, defineProperty and Object.assign', () => {
    expect(sets('let mine = 1;\nmine = 2;\nloose = 1;\n')).toEqual(['loose']);
    expect(sets("window.a = 1;\nglobalThis.b = 2;\nglobal['c'] = 3;\nself.d = 4;\n")).toEqual(['a', 'b', 'c', 'd']);
    expect(sets("vi.spyOn(globalThis, 'e');\nObject.defineProperty(window, 'f', { value: 1 });\n")).toEqual(['e', 'f']);
    expect(sets('Object.assign(globalThis, { g: 1, h() {} });\n')).toEqual(['g', 'h']);
  });

  it("reads a test's own helper given the global object and a name, as spy(globalThis, 'x')", () => {
    const src =
      'const spy = (owner, name) => { owner[name] = () => 1; };\n' +
      "spy(globalThis, 'withMissingLeftOut');\nspy(StudentVoice, 'profile');\nhelper(window, 'not a name');\n";
    expect(sets(src)).toEqual(['withMissingLeftOut']);
  });

  it('counts the names a test hands a helper that sets names by name, and those the helper reads from a test', () => {
    const repo = memRepo({
      'tests/helpers/rec.js':
        "const LIST = readFileSync('tests/guard.test.js', 'utf-8');\n" +
        'export function rec(more) { for (const n of more) globalThis[n] = () => 1; }\n',
      'tests/guard.test.js': "const WRITERS = ['upsertScore'];\n",
      'tests/a.test.js': "import { rec } from './helpers/rec.js';\nrec(['saveAssessments']);\n",
      'tests/b.test.js': "const unrelated = ['notSet'];\n",
    });
    expect([...testSets(repo).keys()].sort()).toEqual(['saveAssessments', 'upsertScore']);
  });

  it('counts every key and every name-like string of a test that works out the names it sets', () => {
    const src =
      "const mocks = { getScores: () => ({}), saveScores() {} };\nconst more = ['sortStudents', 'not a name'];\n" +
      'for (const k of Object.keys(mocks)) globalThis[k] = mocks[k];\n';
    expect(sets(src)).toEqual(['getScores', 'saveScores', 'sortStudents']);
  });

  it('reads the browser specs too, and leaves a test that only reads a global out', () => {
    const repo = memRepo({
      'e2e/a.spec.js': 'await page.evaluate(() => { window.pageStub = () => 1; });\n',
      'tests/b.test.js': 'expect(getScores).toBeTypeOf("function");\n',
    });
    expect([...testSets(repo).keys()]).toEqual(['pageStub']);
  });

  it('reads a set through a name given the global object, as a page script that writes `const w = window`', () => {
    const src =
      'await page.evaluate(() => {\n  const w = /** @type {any} */ (window);\n  const real = w.reload;\n' +
      '  w.reload = () => real();\n  let g;\n  g = globalThis;\n  g.other = 1;\n});\n';
    expect([...testSets(memRepo({ 'e2e/a.spec.js': src })).keys()].sort()).toEqual(['other', 'reload']);
    // A name given anything else is not the global object.
    expect(sets('const w = makeStub();\nw.reload = () => 1;\n')).toEqual([]);
  });
});

describe('rule TEST_SEAMS: a function a test stubs', () => {
  const repo = fixture('_a');
  const r = convert(repo, BOTH);
  const rows = r.edits.get('shared/rows.js');

  it('becomes a getter and setter on window, the type check told the set is meant', () => {
    expect(r.ok).toBe(true);
    const plan = r.plans.find(p => p.rel === 'shared/rows.js');
    expect(plan.shared).toEqual(['_aRows']);
    expect(plan.seams).toEqual(['_aRows']);
    expect(plan.bridge).toEqual(['_aCount']);
    expect(rows).toContain('export function _aRows(cid) {');
    expect(rows).toContain(
      'Object.defineProperties(window, {\n' +
        '  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)\n' +
        '  _aRows: { get: () => _aRows, set: value => (_aRows = value), configurable: true },\n});',
    );
  });

  it('is read as a global, never imported, by a module beside it, and proves', () => {
    const use = r.plans.find(p => p.rel === 'shared/use.js');
    expect(use.imports.size).toBe(0);
    expect(use.late.map(l => l.name)).toEqual(['_aRows']);
    expect(r.edits.get('shared/use.js')).not.toMatch(/^import /m);
    expect(proof(repo, r.edits, BOTH)).toBe('PROVED');
  });

  it('writes a long name on lines of its own, the exception above its setter', () => {
    const p = '_aVeryLongNameForAReaderThatTheTestsStubOnTheGlobalObject';
    const long = convert(fixture(p), ['shared/rows.js']).edits.get('shared/rows.js');
    expect(long).toContain(
      `  ${p}Rows: {\n    get: () => ${p}Rows,\n` +
        '    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)\n' +
        `    set: value => (${p}Rows = value),\n    configurable: true,\n  },`,
    );
  });

  it('refuses a const a test sets that its own file reads, which no getter could follow', () => {
    const c = fixture('_b', {
      'shared/rows.js': `// @ts-check\nconst _bLimit = 3;\nfunction _bOver(n) {\n  return n > _bLimit;\n}\n`,
      'tests/rows.test.js': '_bLimit = 4;\n',
    });
    const rr = convert(c, ['shared/rows.js']);
    expect(rr.ok).toBe(false);
    expect(rr.plans[0].refusals.map(x => x.code)).toEqual(['TEST_SEAM']);
  });
});

describe('the proof catches a TEST_SEAMS bridge that goes wrong', () => {
  const repo = fixture('_c');
  const made = convert(repo, BOTH).edits;
  const prove = (file, f) => {
    const edits = new Map(made);
    edits.set(file, f(made.get(file)));
    return proof(repo, edits, BOTH);
  };

  it('passes as made', () => expect(prove('shared/rows.js', t => t)).toBe('PROVED'));
  it('a tested function on a plain copy', () =>
    expect(
      prove('shared/rows.js', t =>
        t
          .replace(/Object\.defineProperties\(window, \{[\s\S]*?\n\}\);/, '')
          .replace('Object.assign(window, { _cCount });', 'Object.assign(window, { _cRows, _cCount });'),
      ),
    ).toMatch(/_cRows is set by a test \(tests\/rows.test.js\): it must be on the getter-and-setter bridge/));
  it('a name on the getter and setter that nothing sets', () =>
    expect(
      prove('shared/rows.js', t =>
        t
          .replace('Object.assign(window, { _cCount });', '')
          .replace(
            '  _cRows: { get',
            '  // @ts-expect-error: x\n  _cCount: { get: () => _cCount, set: value => (_cCount = value) },\n  _cRows: { get',
          ),
      ),
    ).toMatch(
      /shares _cCount, which is not a top-level var or let \(SHARED_VARIABLES\), or a function a test sets \(TEST_SEAMS\)/,
    ));
  it('a variable on the getter and setter that no file or test sets', () => {
    const v = fixture('_f', { 'shared/rows.js': 'var _fFlag = 0;\n' + rowsJs('_f') });
    const edits = new Map(convert(v, BOTH).edits);
    const t = edits.get('shared/rows.js');
    edits.set(
      'shared/rows.js',
      t
        .replace(/Object\.assign\(window, \{ _fFlag, /, 'Object.assign(window, { ')
        .replace(
          'Object.defineProperties(window, {\n',
          'Object.defineProperties(window, {\n  _fFlag: { get: () => _fFlag, set: value => (_fFlag = value) },\n',
        ),
    );
    expect(proof(v, edits, BOTH)).toMatch(/shares _fFlag, which no other file or test sets/);
  });
  it('a module that imports a tested name', () =>
    expect(
      prove('shared/use.js', t => t.replace('/* Use. */\n', "/* Use. */\nimport { _cRows } from './rows.js';\n")),
    ).toMatch(/NOT PROVED shared\/use.js: imports _cRows/));
});

/* ── The stub reaches the same callers through the modules as through today's globals ──────────────────────────── */

/* Each step runs as a test runs it; after each, the three callers are read: the stubbed file's own function (a), the
   module beside it (b) and the classic file (c). */
const steps = p => [
  `globalThis.${p}Kept = ${p}Rows;`,
  `globalThis.${p}Rows = () => ['stub'];`,
  `${p}Rows = function () { return ['bare stub']; };`,
  `globalThis.${p}Rows = ${p}Kept;`,
];
const look = p => `JSON.stringify([${p}Count('x'), ${p}First('x'), ${p}Old.first('x')])`;

/** Today: every file classic, in one global scope, as the page runs them. */
function runClassic(p) {
  const ctx = vm.createContext({});
  vm.runInContext('var window = globalThis;', ctx);
  for (const src of [rowsJs(p), useJs(p), oldJs(p)]) vm.runInContext(src, ctx);
  return [vm.runInContext(look(p), ctx)].concat(
    steps(p).map(s => {
      vm.runInContext(s, ctx);
      return vm.runInContext(look(p), ctx);
    }),
  );
}

/** After: the converted files written out and imported as real modules, the classic file run as a script. `swap`
    changes a module's text first (to show what a plain copy on window would do). */
async function runConverted(p, swap = t => t) {
  const repo = fixture(p);
  const r = convert(repo, BOTH);
  expect(r.ok).toBe(true);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-test-seams-'));
  try {
    for (const rel of ['shared/rows.js', 'shared/use.js', 'teacher/old.js']) {
      const text = BOTH.includes(rel) ? swap(r.edits.get(rel)) : repo.read(rel);
      fs.mkdirSync(path.join(dir, path.dirname(rel)), { recursive: true });
      fs.writeFileSync(path.join(dir, rel), text);
      if (BOTH.includes(rel)) await import(pathToFileURL(path.join(dir, rel)).href);
      else vm.runInThisContext(text, { filename: rel });
    }
    return [vm.runInThisContext(look(p))].concat(
      steps(p).map(s => {
        vm.runInThisContext(s);
        return vm.runInThisContext(look(p));
      }),
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

describe('a stub on the global object reaches every caller through the getter and setter, as through the global', () => {
  it('reaches (a) the module itself, (b) a module beside it and (c) a classic file, and the original comes back', async () => {
    const before = runClassic('_d');
    expect(before).toEqual([
      '["1:real x","real x","real x"]',
      '["1:real x","real x","real x"]',
      '["1:stub","stub","stub"]',
      '["1:bare stub","bare stub","bare stub"]',
      '["1:real x","real x","real x"]',
    ]);
    expect(await runConverted('_d')).toEqual(before);
  });

  it('takes vi.spyOn, which puts its spy on the getter and reaches the module beside it and the classic file', async () => {
    const p = '_g';
    await runConverted(p);
    const spy = vi.spyOn(globalThis, `${p}Rows`).mockReturnValue(['spy']);
    try {
      expect(vm.runInThisContext(`JSON.stringify([${p}First('x'), ${p}Old.first('x')])`)).toBe('["spy","spy"]');
    } finally {
      spy.mockRestore();
    }
    expect(vm.runInThisContext(look(p))).toBe('["1:real x","real x","real x"]');
  });

  it('where a plain copy on window, the shape TEST_SEAMS replaces, reaches neither module', async () => {
    const p = '_e';
    const copy = t =>
      t
        .replace(/Object\.defineProperties\(window, \{[\s\S]*?\n\}\);/, '')
        .replace(`Object.assign(window, { ${p}Count });`, `Object.assign(window, { ${p}Rows, ${p}Count });`);
    const after = await runConverted(p, copy);
    expect(after[2]).toBe('["1:real x","stub","stub"]');
    expect(after).not.toEqual(runClassic(p));
  });
});
