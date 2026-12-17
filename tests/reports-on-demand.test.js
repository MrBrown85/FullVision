/**
 * Scripts the router loads on demand (teacher/router.ts _onDemand).
 *
 * Reports' scripts, Assignments' rubric scripts, and the scripts one button
 * uses (Print Grades, Copy Grading Setup, the QR maker for slips and cards)
 * are not tags in teacher/app.html, so tests/sw-precache.test.js, which
 * reads the page's tags, no longer covers them. Each one must still be
 * precached by sw.js (each opens offline after a first visit that never
 * used it), exist on disk, and not also be a tag in app.html (it would run
 * twice).
 */
import { appSource } from './helpers/app-source.js';
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { pageGlobals } from '../scripts/lint-globals.mjs';
import { fullUrls } from '../scripts/sw-precache.mjs';
import { diskRepo, routerImports } from '../scripts/modules/repo.mjs';
import { sourceTypeOf } from '../scripts/source-type.mjs';
import { DESKTOP_ENTRY, desktopFiles } from './helpers/entry-files.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const swSource = readFileSync(resolve(root, 'sw.js'), 'utf-8');
const routerSource = appSource(resolve(root, 'teacher/router.ts'));

// The list as the built site has it: sw.js's own entries and every file the pages load by a tag
// (scripts/sw-precache.mjs, run by scripts/build.sh).
function precacheUrls() {
  return fullUrls(swSource, page => readFileSync(resolve(root, page), 'utf-8'));
}

// The router's _onDemand table.
function onDemandTable() {
  const match = routerSource.match(/var _onDemand = (\{[\s\S]*?\n {2}\});/);
  expect(match).not.toBeNull();
  return new Function('return ' + match[1])();
}

// Every script path named in the router's _onDemand table.
function onDemandScripts() {
  return Object.values(onDemandTable()).flatMap(spec => spec.scripts);
}

describe('scripts loaded on demand', () => {
  const scripts = onDemandScripts();

  it('the router names Reports and its scripts', () => {
    expect(scripts).toContain('/teacher/page-reports.ts');
    expect(scripts.length).toBeGreaterThan(1);
  });

  it('the router names the print, QR and rubric-bank scripts, each where it is used', () => {
    const table = onDemandTable();
    expect(table['/assignments'].scripts).toEqual(['/teacher/rubric-library.ts', '/teacher/rubric-bank.ts']);
    expect(table.gradesPrint.scripts).toEqual(['/teacher/grades-print.ts']);
    expect(table.gradingSetupCopy.scripts).toEqual([
      '/teacher/grading-setup-copy.ts',
      '/teacher/grading-setup-copy-dialog.ts',
    ]);
    expect(table.qrcode.scripts).toEqual(['/vendor/qrcode.js']);
    // Each entry names the globals that say its scripts have run, and each
    // button's entry a title for its Could Not Open question.
    Object.entries(table).forEach(([key, spec]) => {
      expect(spec.needs || [spec.page], key).not.toContain(undefined);
      if (key.charAt(0) !== '/') expect(typeof spec.title, key).toBe('string');
    });
  });

  it('each button that uses one waits for it first', () => {
    const read = rel => readFileSync(resolve(root, rel), 'utf-8');
    expect(read('teacher/page-gradebook.ts')).toMatch(
      /Router\.withScripts\('gradesPrint', function \(\) \{\s+if \(window\.GradesPrint\) GradesPrint\.open\(/,
    );
    expect(read('teacher/cm-edit-actions.ts')).toMatch(
      /Router\.withScripts\('gradingSetupCopy', function \(\) \{[\s\S]{0,600}GradingSetupCopy\.openDialog\(/,
    );
    // Every sheet of slips or cards prints through printSheet, the only caller of qrSvg's QR maker.
    expect(read('teacher/qr-slips.ts')).toMatch(
      /function printSheet\(items, renderCell, titleParts\) \{[\s\S]{0,200}Router\.withScripts\('qrcode', function \(\) \{/,
    );
  });

  it('are each in the service worker precache list', () => {
    const urls = precacheUrls();
    expect(scripts.filter(src => !urls.includes(src))).toEqual([]);
  });

  it('each exist on disk', () => {
    expect(scripts.filter(src => !existsSync(resolve(root, src.slice(1))))).toEqual([]);
  });

  it('are not also tags in teacher/app.html, nor imports of its entry', () => {
    const html = readFileSync(resolve(root, 'teacher/app.html'), 'utf-8');
    const tagged = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(m => m[1].split('?')[0]);
    expect(tagged).toContain('/' + DESKTOP_ENTRY);
    // The page runs its files from its entry, teacher/entry.js (docs/plans/es-modules-plan.md, slice 10).
    const run = [...tagged, ...desktopFiles().map(f => '/' + f)];
    expect(scripts.filter(src => run.includes(src))).toEqual([]);
  });

  it("are in the desktop page's lazy list for the linter", () => {
    const { lazy } = pageGlobals(root).pages.desktop;
    expect(scripts.filter(src => !lazy.includes(src.slice(1)))).toEqual([]);
  });

  /* A module in a list is loaded by its own import() in teacher/router-imports.ts, with a literal path a build can
     follow; every other file by a script tag. routerImports() throws on a key that is not the file its import()
     names, or an import() whose path is not a literal. */
  it('the ones loaded with import() are modules the router lists, in its order, each import() naming its key', () => {
    const imported = [...routerImports(diskRepo(root))].map(f => '/' + f);
    expect(imported.length).toBeGreaterThan(0);
    expect(imported.filter(src => !scripts.includes(src))).toEqual([]);
    expect(imported).toEqual(scripts.filter(src => imported.includes(src)));
    for (const src of scripts)
      expect(sourceTypeOf(readFileSync(resolve(root, src.slice(1)), 'utf-8')), src).toBe(
        imported.includes(src) ? 'module' : 'script',
      );
  });
});
