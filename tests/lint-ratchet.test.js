/**
 * An undefined name in a file listed in scripts/lint-ratchet.mjs fails the
 * build (S19-D15). The lint runs on the real tree and on edited copies passed
 * through stdin, so no tracked file is written.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { pageGlobals } from '../scripts/lint-globals.mjs';
import { guardedWhere, NO_UNDEF_FILES, strictGlobals } from '../scripts/lint-ratchet.mjs';

const ROOT = join(new URL('.', import.meta.url).pathname, '..');
const SCRIPT = join(ROOT, 'scripts/lint-ratchet.mjs');

function ratchet(args, input) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { cwd: ROOT, input, encoding: 'utf8' });
}

function withLine(file, line) {
  return readFileSync(join(ROOT, file), 'utf8') + '\n' + line + '\n';
}

describe('lint ratchet', () => {
  it('covers the data files split out of shared/data.ts', () => {
    expect(NO_UNDEF_FILES).toContain('shared/data-roster.ts');
    expect(NO_UNDEF_FILES.length).toBeGreaterThanOrEqual(24);
  });

  it('passes on the real tree', () => {
    const r = ratchet([]);
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
  }, 60000);

  it('fails when a covered file gains an undefined name', () => {
    const r = ratchet(
      ['--stdin-filename', 'shared/data-roster.ts'],
      withLine('shared/data-roster.ts', 'rosterTypo();'),
    );
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("'rosterTypo' is not defined by any script the pages load");
  }, 60000);

  it('allows a file two pages load only a name both have, and says which page lacks the other', () => {
    const page = (scripts, definedIn) => {
      const globals = Object.fromEntries(Object.keys(definedIn).map(name => [name, 'writable']));
      return { scripts, definedIn, globals, tagGlobals: globals, lazy: [], runtimeDefinedIn: {} };
    };
    const both = { esc: ['shared/html.ts'] };
    const pages = {
      phone: page(['shared/html.ts', 'shared/grader.ts'], { ...both, Grader: ['shared/grader.ts'] }),
      student: page(['shared/html.ts'], both),
    };
    const byFile = { 'shared/made-up.ts': ['phone', 'student'] };
    expect(strictGlobals('shared/made-up.ts', byFile, pages)).toEqual({ esc: 'writable' });
    expect(guardedWhere('shared/made-up.ts', byFile, pages)).toEqual({
      Grader: 'the phone loads it from shared/grader.ts; the student page does not load it.',
    });
  });

  it('does not fail on warnings', () => {
    const r = ratchet(
      ['--stdin-filename', 'shared/data-roster.ts'],
      withLine('shared/data-roster.ts', 'function _ratchetUnusedLocals() { var unusedLocal; }'),
    );
    expect(r.status).toBe(0);
  }, 60000);

  it('reads the scripts the phone loads on demand from the code', () => {
    const { pages } = pageGlobals(ROOT);
    expect(pages.phone.runtime).toEqual(
      expect.arrayContaining(['shared/seed-data.js', 'curriculum_data.js', 'shared/bank-comment.js']),
    );
    for (const f of pages.phone.runtime) expect(pages.phone.scripts).not.toContain(f);
    expect(pages.phone.tagGlobals).not.toHaveProperty('DEFAULT_COURSES');
  });

  it('fails when a covered file uses an on-demand name unguarded', () => {
    // DEFAULT_COURSES is shared/seed-data.js, loaded only in Demo Mode.
    const r = ratchet(
      ['--stdin-filename', 'shared/data.ts'],
      withLine('shared/data.ts', 'var _ratchetCourses = DEFAULT_COURSES.x;'),
    );
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("'DEFAULT_COURSES' is not on every page that loads this file");
    expect(r.stdout).toContain('shared/seed-data.js, which loads only on demand');
    expect(r.stdout).toContain('Guard this use with `typeof DEFAULT_COURSES`');
  }, 60000);

  it('fails on a new unguarded use of a name the file already uses guarded', () => {
    // data-map-helpers.ts reads LEARNING_MAP behind a typeof guard; this read is not.
    const r = ratchet(
      ['--stdin-filename', 'shared/data-map-helpers.ts'],
      withLine('shared/data-map-helpers.ts', 'var _ratchetMap = LEARNING_MAP.x;'),
    );
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("'LEARNING_MAP' is not on every page");
    expect(r.stdout).toContain('1 problem');
  }, 60000);

  it('fails on a guard that does not prove the name is there', () => {
    const r = ratchet(
      ['--stdin-filename', 'shared/data-roster.ts'],
      withLine(
        'shared/data-roster.ts',
        [
          "var _r1 = typeof LEARNING_MAP === 'undefined' ? LEARNING_MAP : null;",
          "var _r2 = typeof LEARNING_MAP !== 'undefined' || LEARNING_MAP;",
          "if (typeof seedIfNeeded === 'function') {} else seedIfNeeded();",
        ].join('\n'),
      ),
    );
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('3 problems');
  }, 60000);

  it('passes guarded uses: if, ? : and &&', () => {
    const r = ratchet(
      ['--stdin-filename', 'shared/data-roster.ts'],
      withLine(
        'shared/data-roster.ts',
        [
          "if (typeof seedIfNeeded === 'function') seedIfNeeded();",
          "var _g1 = typeof LEARNING_MAP !== 'undefined' && LEARNING_MAP.x;",
          "var _g2 = typeof DEFAULT_COURSES !== 'undefined' && DEFAULT_COURSES.x ? DEFAULT_COURSES.x : null;",
          "if (typeof seedIfNeeded === 'function') { Promise.resolve().then(function () { seedIfNeeded(); }); }",
        ].join('\n'),
      ),
    );
    expect(r.stdout).not.toContain('error');
    expect(r.status).toBe(0);
  }, 60000);
});
