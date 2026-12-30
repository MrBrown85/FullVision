/**
 * SHARED_VARIABLES (scripts/modules/rules.mjs): a top-level variable another file sets, or that its own file
 * sets again while another file reads it, becomes a getter and setter on window when the file becomes a module. The
 * shape is shared/calc.ts's caches, which clearProfCache empties and teacher-mobile/calc-scale.ts swaps out and back.
 *
 * Three parts: the converter writes the bridge and proves it; the proof refuses a copy, a wrong getter or an import
 * of a shared name; and the same swaps, clears and sets leave the same cache state through the bridge as through
 * today's globals (the run below does each step in the classic files, then in the modules, and compares).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';
import { convert } from '../scripts/modules/convert.mjs';
import { proveFiles } from '../scripts/modules/prove.mjs';
import { overlay } from '../scripts/modules/repo.mjs';
import { appSource } from './helpers/app-source.js';

const memRepo = files => ({ root: '/nowhere', list: () => Object.keys(files), read: rel => files[rel] ?? null });
const page = srcs =>
  '<!doctype html>\n<html><body>\n' +
  srcs.map(s => `<script defer src="/${s}"></script>\n`).join('') +
  '</body></html>\n';

/* calc.js in small: two caches, the function that empties them, one that fills them and one that reads them. Each
   fixture has its own names (`p`), because a module's getter and setter stay on the test's global once defined. */
const cacheJs = p =>
  `// @ts-check\n/* Caches. */\nvar ${p}Hits = {};\nvar ${p}Rows = {};\n\n` +
  `function ${p}Clear() {\n  ${p}Hits = {};\n  ${p}Rows = {};\n}\n\n` +
  `function ${p}Fill(k) {\n  ${p}Hits[k] = (${p}Hits[k] || 0) + 1;\n  ${p}Rows[k] = [k];\n}\n\n` +
  `function ${p}Peek() {\n  return JSON.stringify({ hits: ${p}Hits, rows: ${p}Rows });\n}\n`;
/* calc-scale.js in small: save the caches, put in empty ones, run, put the saved ones back, also on a throw. */
const swapJs = p =>
  `// @ts-check\n/* Swap. */\nfunction ${p}Swap(fn) {\n  var was = [${p}Hits, ${p}Rows];\n  ${p}Hits = {};\n` +
  `  ${p}Rows = {};\n  try {\n    return fn();\n  } finally {\n    ${p}Hits = was[0];\n    ${p}Rows = was[1];\n  }\n}\n`;
const readerJs = p => `// @ts-check\nwindow.Reader = { n: () => Object.keys(${p}Hits).length };\n`;

const fixture = p =>
  memRepo({
    'teacher-mobile/index.html': page(['shared/cache.js', 'teacher-mobile/swap.js', 'teacher-mobile/reader.js']),
    'shared/cache.js': cacheJs(p),
    'teacher-mobile/swap.js': swapJs(p),
    'teacher-mobile/reader.js': readerJs(p),
    'tests/setup.js':
      "// setup\nload('shared/cache.js');\nload('teacher-mobile/swap.js');\nload('teacher-mobile/reader.js');\n",
  });

const proof = (repo, edits, rels) => {
  const r = proveFiles(repo, overlay(repo, edits), rels);
  return r.ok ? 'PROVED' : r.lines.find(l => l.startsWith('NOT PROVED'));
};

describe('SHARED_VARIABLES: a variable another file sets', () => {
  const repo = fixture('_a');
  const r = convert(repo, ['shared/cache.js']);
  const text = r.edits.get('shared/cache.js');

  it('becomes a getter and setter on window, every statement that sets it as it was', () => {
    expect(r.ok).toBe(true);
    expect(r.plans[0].shared).toEqual(['_aHits', '_aRows']);
    expect(r.plans[0].bridge).toEqual(['_aClear', '_aFill', '_aPeek']);
    expect(text).toContain('export var _aHits = {};');
    expect(text).toContain('function _aClear() {\n  _aHits = {};\n  _aRows = {};\n}');
    expect(text).toContain(
      'Object.defineProperties(window, {\n' +
        '  _aHits: { get: () => _aHits, set: value => (_aHits = value) },\n' +
        '  _aRows: { get: () => _aRows, set: value => (_aRows = value) },\n});',
    );
    expect(r.plans[0].notes.join('\n')).toContain('_aHits is set again by teacher-mobile/swap.js');
  });

  it('is declared with the module types and proves', () => {
    expect(r.edits.get('types/globals/shared/cache.d.ts')).toContain(
      "declare var _aHits: typeof import('../../../shared/cache.js')._aHits;",
    );
    expect(proof(repo, r.edits, ['shared/cache.js'])).toBe('PROVED');
  });

  it('is read and set as a global, never imported, by a file that becomes a module beside it', () => {
    const both = convert(repo, ['shared/cache.js', 'teacher-mobile/swap.js']);
    expect(both.ok).toBe(true);
    const swap = both.plans.find(p => p.rel === 'teacher-mobile/swap.js');
    expect(swap.imports.size).toBe(0);
    expect(swap.late.filter(l => l.shared).map(l => l.name)).toEqual(['_aHits', '_aRows']);
    expect(both.edits.get('teacher-mobile/swap.js')).not.toMatch(/^import /m);
    expect(proof(repo, both.edits, ['shared/cache.js', 'teacher-mobile/swap.js'])).toBe('PROVED');
  });

  it('also covers a variable only its own file sets again, which another file reads', () => {
    const only = memRepo({
      'teacher-mobile/index.html': page(['shared/cache.js', 'teacher-mobile/reader.js']),
      'shared/cache.js': cacheJs('_b'),
      'teacher-mobile/reader.js': readerJs('_b'),
    });
    const rr = convert(only, ['shared/cache.js']);
    expect(rr.ok).toBe(true);
    expect(rr.plans[0].shared).toEqual(['_bHits']);
    expect(rr.plans[0].notes).toContain(
      '_bRows is set again by this file and read nowhere else: exported, not on the bridge',
    );
    expect(proof(only, rr.edits, ['shared/cache.js'])).toBe('PROVED');
  });

  it('still refuses a name that is not a top-level var or let, saying why', () => {
    const fnSet = memRepo({
      'teacher-mobile/index.html': page(['shared/cache.js', 'teacher-mobile/swap.js']),
      'shared/cache.js': cacheJs('_c'),
      'teacher-mobile/swap.js': '// @ts-check\n_cClear = function () {};\n',
    });
    const rr = convert(fnSet, ['shared/cache.js']);
    expect(rr.ok).toBe(false);
    expect(rr.plans[0].refusals.map(x => x.code)).toEqual(['NAME_REASSIGNED_ELSEWHERE']);
    expect(rr.plans[0].blockers[0]).toContain(
      'SHARED_VARIABLES cannot give one (_cClear is not a top-level var or let',
    );
  });
});

describe('the proof catches a SHARED_VARIABLES bridge that goes wrong', () => {
  const repo = fixture('_d');
  const made = convert(repo, ['shared/cache.js', 'teacher-mobile/swap.js']).edits;
  const prove = (file, f) => {
    const edits = new Map(made);
    edits.set(file, f(made.get(file)));
    return proof(repo, edits, ['shared/cache.js', 'teacher-mobile/swap.js']);
  };

  it('passes as made', () => expect(prove('shared/cache.js', t => t)).toBe('PROVED'));
  it('a copy on window in place of the getter and setter', () =>
    expect(
      prove('shared/cache.js', t =>
        t.replace(/Object\.defineProperties\(window, \{[\s\S]*?\n\}\);/, 'Object.assign(window, { _dHits, _dRows });'),
      ),
    ).toMatch(/_dHits is set again by teacher-mobile\/swap.js: a copy on window would go stale/));
  it('one name left off the getter and setter', () =>
    expect(prove('shared/cache.js', t => t.replace(/\n {2}_dRows: \{ get[^\n]*/, ''))).toMatch(
      /_dRows is set again by teacher-mobile\/swap.js/,
    ));
  it('a getter that reads another variable', () =>
    expect(prove('shared/cache.js', t => t.replace('get: () => _dHits', 'get: () => _dRows'))).toMatch(
      /is neither the old statement/,
    ));
  it('a setter that sets another variable', () =>
    expect(
      prove('shared/cache.js', t => t.replace('set: value => (_dRows = value)', 'set: value => (_dHits = value)')),
    ).toMatch(/is neither the old statement/));
  it('a module that imports a shared name', () =>
    expect(
      prove('teacher-mobile/swap.js', t =>
        t.replace('/* Swap. */\n', "/* Swap. */\nimport { _dHits } from '../shared/cache.js';\n"),
      ),
    ).toMatch(
      /NOT PROVED teacher-mobile\/swap.js: imports _dHits, which shared\/cache.js shares through a getter and setter/,
    ));
});

/* ── The same cache state through the bridge as through today's globals ─────────────────────────────────────── */

/* Each step is run as a classic script would run it (a test file, a classic page file): the caches filled, swapped
   (nested, and with a throw inside), emptied, and set from outside both by bare name and through window. After each
   step the state is read three ways: by the caches' own file, as bare globals and as window names. */
const steps = p => [
  `${p}Fill('a');`,
  `${p}Swap(function () { ${p}Fill('b'); ${p}Fill('c'); });`,
  `${p}Fill('a');`,
  `try { ${p}Swap(function () { ${p}Fill('x'); throw new Error('stop'); }); } catch (e) {}`,
  `${p}Swap(function () { ${p}Swap(function () { ${p}Fill('n'); }); ${p}Fill('m'); });`,
  `${p}Swap(function () { ${p}Clear(); ${p}Fill('inner'); });`,
  `${p}Hits = { set: 1 };`,
  `window.${p}Rows = { win: [1] };`,
  `${p}Fill('d');`,
  `${p}Clear();`,
  `${p}Fill('e');`,
  `var seen = ${p}Swap(function () { return ${p}Peek(); }); ${p}Fill(seen.length > 20 ? 'long' : 'short');`,
];
const look = p =>
  `JSON.stringify([${p}Peek(), JSON.stringify({ hits: ${p}Hits, rows: ${p}Rows }), ` +
  `JSON.stringify({ hits: window.${p}Hits, rows: window.${p}Rows }), Reader.n()])`;

/** Today: every file classic, in one global scope, as the page runs them. */
function runClassic(p) {
  const ctx = vm.createContext({});
  vm.runInContext('var window = globalThis;', ctx);
  for (const src of [cacheJs(p), swapJs(p), readerJs(p)]) vm.runInContext(src, ctx);
  return steps(p).map(s => {
    vm.runInContext(s, ctx);
    return vm.runInContext(look(p), ctx);
  });
}

/** After: the converted files written out and imported as real modules, the rest run as classic scripts. */
async function runConverted(p, rels) {
  const r = convert(fixture(p), rels);
  expect(r.ok).toBe(true);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-shared-vars-'));
  try {
    for (const rel of ['shared/cache.js', 'teacher-mobile/swap.js', 'teacher-mobile/reader.js']) {
      const text = r.edits.get(rel) ?? fixture(p).read(rel);
      fs.mkdirSync(path.join(dir, path.dirname(rel)), { recursive: true });
      fs.writeFileSync(path.join(dir, rel), text);
      if (rels.includes(rel)) await import(pathToFileURL(path.join(dir, rel)).href);
      else vm.runInThisContext(text, { filename: rel });
    }
    return steps(p).map(s => {
      vm.runInThisContext(s);
      return vm.runInThisContext(look(p));
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

describe('a cache swap through the getter and setter leaves the same state as through the global', () => {
  it('with the caches module and the swapping file classic', async () => {
    const before = runClassic('_e');
    expect(new Set(before).size).toBeGreaterThan(5);
    expect(await runConverted('_e', ['shared/cache.js'])).toEqual(before);
  });

  it('with both files modules', async () => {
    const before = runClassic('_f');
    expect(await runConverted('_f', ['shared/cache.js', 'teacher-mobile/swap.js'])).toEqual(before);
  });

  it('and a plain copy on window, the shape SHARED_VARIABLES replaces, would not', async () => {
    const p = '_g';
    const r = convert(fixture(p), ['shared/cache.js']);
    const copy = r.edits
      .get('shared/cache.js')
      .replace(/Object\.defineProperties\(window, \{[\s\S]*?\n\}\);/, `Object.assign(window, { ${p}Hits, ${p}Rows });`);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-shared-vars-'));
    try {
      fs.mkdirSync(path.join(dir, 'shared'));
      fs.writeFileSync(path.join(dir, 'shared/cache.js'), copy);
      await import(pathToFileURL(path.join(dir, 'shared/cache.js')).href);
      vm.runInThisContext(swapJs(p));
      vm.runInThisContext(readerJs(p));
      const after = steps(p).map(s => {
        vm.runInThisContext(s);
        return vm.runInThisContext(look(p));
      });
      expect(after).not.toEqual(runClassic(p));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('appSource, for a test that runs the module as a classic script', () => {
  it('blanks the getter and setter, keeping line numbers, so the var is the global as before', () => {
    const p = '_h';
    const text = convert(fixture(p), ['shared/cache.js']).edits.get('shared/cache.js');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-shared-vars-'));
    try {
      const file = path.join(dir, 'cache.js');
      fs.writeFileSync(file, text);
      const src = appSource(file);
      expect(src.split('\n').length).toBe(text.split('\n').length);
      expect(src).not.toContain('defineProperties');
      expect(src).toContain('Object.assign(window, {');
      const ctx = vm.createContext({});
      vm.runInContext('var window = globalThis;', ctx);
      vm.runInContext(src, ctx);
      vm.runInContext(swapJs(p) + readerJs(p), ctx);
      const classic = vm.createContext({});
      vm.runInContext('var window = globalThis;', classic);
      vm.runInContext(cacheJs(p) + swapJs(p) + readerJs(p), classic);
      for (const s of steps(p)) {
        vm.runInContext(s, ctx);
        vm.runInContext(s, classic);
        expect(vm.runInContext(look(p), ctx)).toBe(vm.runInContext(look(p), classic));
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
