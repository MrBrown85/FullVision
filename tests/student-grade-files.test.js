/**
 * The files the student page fetches when a screen that shows a grade opens (s/app.ts, GRADE_FILES and
 * whenGradesAreIn): shared/student-grades.ts among them. Each is a module (ES modules slices 5 and 8), fetched by its own
 * import() with a literal path, so a build that follows imports finds it (slice 9). They are preloaded together,
 * then run one after the other in the list's order, as their tags with async = false did. One that fails is let go
 * and tried again on the next call, at a new address (?retry=1), since a browser may keep a module's failed fetch.
 * On a built page (the Vite build) the preload names the built file, and a retry is the same import() again.
 */
import { readFileSync } from 'node:fs';
import { parse } from 'acorn';
import { codeOf } from '../scripts/source-code.mjs';
import { full } from 'acorn-walk';
import { describe, expect, it } from 'vitest';
import { openStudentPage } from './helpers/student-page-context.js';

const scripts = page => [...page.run('document.head.querySelectorAll("script[src]")')];
const links = page =>
  [...page.run('document.head.querySelectorAll("link[href]")')].map(l => [
    l.getAttribute('href'),
    l.getAttribute('rel'),
  ]);
const mark = (page, list) => page.T.gradeFiles.splice(0, page.T.gradeFiles.length, ...list);
/* An entry of the page's own list, its test made to say "not in". */
const missing = (page, path) => {
  const f = page.T.gradeFiles.find(g => g[0] === path);
  return [f[0], () => false, f[2]];
};

describe('the grade files the student page fetches on demand', () => {
  it('each is imported by a literal path, the path its entry names', () => {
    const page = openStudentPage();
    expect(page.T.gradeFiles.map(f => f[0])).toEqual([
      './student-data.ts',
      '../shared/constants.ts',
      '../shared/student-grades.ts',
      '../shared/student-view.ts',
      './page-view.ts',
    ]);
    // Read from the file itself: the third field is () => import('<the first field>'), nothing else.
    const ast = parse(codeOf('s/app.ts', readFileSync('s/app.ts', 'utf8')), {
      ecmaVersion: 'latest',
      sourceType: 'module',
    });
    let list = null;
    full(ast, n => {
      if (n.type === 'VariableDeclarator' && n.id.name === 'GRADE_FILES') list = n.init;
    });
    const entries = list.elements.map(e => {
      const fn = e.elements[2];
      // () => import('…'), or function () { return import('…'); }
      const body = fn.body.type === 'BlockStatement' ? fn.body.body : [{ type: 'ReturnStatement', argument: fn.body }];
      const arg = body.length === 1 && body[0].type === 'ReturnStatement' ? body[0].argument : null;
      return [e.elements[0].value, arg && arg.type === 'ImportExpression' ? arg.source.value : null];
    });
    expect(entries).toHaveLength(5);
    entries.forEach(([path, imported]) => expect(imported, path).toBe(path));
  });

  it('those not in are preloaded together, then run one after the other in order; no script tag', async () => {
    const page = openStudentPage();
    mark(page, [missing(page, '../shared/constants.ts'), missing(page, '../shared/student-grades.ts')]);
    // What had been fetched when each one ran: calc.js is not asked for until constants.ts has run.
    const seen = [];
    page.net.fail = src => (seen.push([src, page.fetched.slice()]), false);
    const done = page.T.whenGradesAreIn();
    expect(links(page)).toEqual([
      ['../shared/constants.ts', 'modulepreload'],
      ['../shared/student-grades.ts', 'modulepreload'],
    ]);
    await done;
    expect(seen).toEqual([
      ['../shared/constants.ts', ['../shared/constants.ts']],
      ['../shared/student-grades.ts', ['../shared/constants.ts', '../shared/student-grades.ts']],
    ]);
    expect(scripts(page)).toEqual([]);
    expect(page.inFlight()).toBe(0);
  });

  it('a call while one is on its way is the same one; nothing is fetched twice', async () => {
    const page = openStudentPage();
    mark(page, [missing(page, '../shared/student-grades.ts')]);
    const a = page.T.whenGradesAreIn();
    expect(page.T.whenGradesAreIn()).toBe(a);
    await a;
    expect(page.fetched).toEqual(['../shared/student-grades.ts']);
  });

  it('one that fails is let go, the rest still run, and the next call asks for a new address', async () => {
    const page = openStudentPage();
    // student-grades.ts keeps its own test (is it in?); page-view.ts is said to be missing, so it is fetched after that fails.
    mark(page, [missing(page, '../shared/student-grades.ts'), missing(page, './page-view.ts')]);
    page.T.gradeFiles[0][1] = () => page.run('StudentView.canGrade()');
    expect(page.run('StudentView.canGrade()')).toBe(false);
    page.net.fail = src => src === '../shared/student-grades.ts';
    await expect(page.T.whenGradesAreIn()).resolves.toBeUndefined();
    expect(page.fetchedAs).toEqual(['../shared/student-grades.ts', 'page-view.ts']);
    expect(page.run('StudentView.canGrade()')).toBe(false);

    // Try Again: the network is back. Both still missing are preloaded together at their ?retry=1 addresses, then
    // run in order; student-grades.ts's is a module of its own, and runs.
    page.net.fail = () => false;
    const again = page.T.whenGradesAreIn();
    expect(links(page).slice(2)).toEqual([
      ['../shared/student-grades.ts?retry=1', 'modulepreload'],
      ['./page-view.ts?retry=1', 'modulepreload'],
    ]);
    expect(page.fetchedAs.slice(2)).toEqual([]);
    await again;
    expect(page.fetchedAs.slice(2)).toEqual(['../shared/student-grades.ts?retry=1', 'page-view.ts?retry=1']);
    expect(page.run('StudentView.canGrade()')).toBe(true);
    expect(scripts(page)).toEqual([]);
  });

  it('warmed, each is preloaded as a module, once, and nothing runs', () => {
    const page = openStudentPage();
    mark(page, [missing(page, '../shared/constants.ts'), missing(page, '../shared/student-grades.ts')]);
    page.T.whenGradesAreIn(true);
    page.T.whenGradesAreIn(true);
    expect(links(page)).toEqual([
      ['../shared/constants.ts', 'modulepreload'],
      ['../shared/student-grades.ts', 'modulepreload'],
    ]);
    expect(page.fetched).toEqual([]);
  });

  it('on a built page each is warmed at the file the build says it is in, and asked for again by its import()', async () => {
    // A build has no source addresses: vite.config.mjs writes each grade file's built address on <html>.
    const page = openStudentPage();
    const built = {
      '../shared/constants.ts': '/bundle/constants-1.js',
      '../shared/student-grades.ts': '/bundle/student-grades-1.js',
    };
    page.run(`document.documentElement.setAttribute('data-fv-grade-files', '${JSON.stringify(built)}')`);
    mark(page, [missing(page, '../shared/constants.ts'), missing(page, '../shared/student-grades.ts')]);
    page.T.whenGradesAreIn(true);
    expect(links(page).map(l => l[0])).toEqual(['/bundle/constants-1.js', '/bundle/student-grades-1.js']);
    expect(page.fetched).toEqual([]);
    // Each try is the entry's own import(), which the build rewrote to the same file: a file of a build runs only
    // through that import(), so Try Again asks at the same address, never ?retry=1 and never the source path.
    page.net.fail = () => true;
    await page.T.whenGradesAreIn();
    await page.T.whenGradesAreIn();
    expect(links(page)).toHaveLength(2);
    expect(page.fetchedAs).toEqual(Array(2).fill(['../shared/constants.ts', '../shared/student-grades.ts']).flat());
  });
});
