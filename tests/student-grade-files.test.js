/**
 * The files the student page fetches when a screen that shows a grade opens (s/app.js, GRADE_FILES and
 * whenGradesAreIn): shared/calc.js among them. Each is fetched by a <script> the page adds, in order. A file that
 * has become a module (docs/plans/es-modules-plan.md) is marked so, and is fetched as one, in the same order, and
 * preloaded as one. shared/calc.js is the first so marked (ES modules slice 5); the rest are fetched as before.
 */
import { describe, expect, it } from 'vitest';
import { openStudentPage } from './helpers/student-page-context.js';

const scripts = page =>
  [...page.run('document.head.querySelectorAll("script[src]")')].map(s => [
    s.getAttribute('src'),
    s.getAttribute('type') || 'classic',
  ]);
const links = page =>
  [...page.run('document.head.querySelectorAll("link[href]")')].map(l => [
    l.getAttribute('href'),
    l.getAttribute('rel'),
  ]);
const mark = (page, list) => page.T.gradeFiles.splice(0, page.T.gradeFiles.length, ...list);

describe('the grade files the student page fetches on demand', () => {
  it('shared/calc.js is a module, fetched as one; the rest are classic scripts', () => {
    const page = openStudentPage();
    expect(page.T.gradeFiles.map(f => [f[0], f[2] === true])).toEqual([
      ['student-data.js', false],
      ['../shared/constants.js', false],
      ['../shared/calc.js', true],
      ['../shared/student-view.js', false],
      ['page-view.js', false],
    ]);
  });

  it('a module is fetched as one, in its place in the order; a classic script as before', async () => {
    const page = openStudentPage();
    mark(page, [
      ['../shared/constants.js', () => false],
      ['../shared/calc.js', () => false, true],
    ]);
    page.T.whenGradesAreIn();
    expect(scripts(page)).toEqual([
      ['../shared/constants.js', 'classic'],
      ['../shared/calc.js', 'module'],
    ]);
    expect(page.fetched).toEqual(['../shared/constants.js', '../shared/calc.js']);
    await page.settle();
  });

  it('warmed, a module is preloaded as a module and a classic script as a script, once each', () => {
    const page = openStudentPage();
    mark(page, [
      ['../shared/constants.js', () => false],
      ['../shared/calc.js', () => false, true],
    ]);
    page.T.whenGradesAreIn(true);
    page.T.whenGradesAreIn(true);
    expect(links(page)).toEqual([
      ['../shared/constants.js', 'preload'],
      ['../shared/calc.js', 'modulepreload'],
    ]);
  });
});
