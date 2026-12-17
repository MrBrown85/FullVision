/**
 * The student page's on-demand loaders (docs/plans/es-modules-plan.md, slice 9), each an import() with a literal
 * path, and the stand-in for import() that tests/helpers/student-page-context.js gives the page. A loader's caller
 * goes on (`done`) whether its import arrived or failed, as it did with a script tag's onload and onerror. The
 * stand-in rejects an import a browser would reject (no such file, or a file that throws as it runs) and never throws
 * from its own timer. tests/student-grade-files.test.js covers s/app.ts's grade files.
 */
import { describe, expect, it } from 'vitest';
import { openStudentPage } from './helpers/student-page-context.js';

const SCREENS = ['s/questionnaire.ts', 's/app.ts', 's/assignments.ts'];
/* whenScreensAreIn waits for the page to be read (DOMContentLoaded), as a module runs before it fires. */
const screensIn = page =>
  new Promise(done => {
    page.T.whenScreensAreIn(done);
    page.fireDocument('DOMContentLoaded');
  });
const importIn = (page, from, address) => page.run(`__pageImport(${JSON.stringify(from)}, ${JSON.stringify(address)})`);

describe('the stand-in for import() in the student page context', () => {
  it('reads an address from the site root against the repository, not the disk', async () => {
    const page = openStudentPage();
    await expect(importIn(page, 's/app.ts', '/shared/html.ts')).resolves.toEqual({});
    expect(page.fetched).toEqual(['../shared/html.ts']);
  });

  it('a file that is not there: the import rejects, and a script tag for it gets onerror', async () => {
    const page = openStudentPage();
    await expect(importIn(page, 's/app.ts', '/vendor/pdfjs/no-such-file.js')).rejects.toThrow(
      'Failed to fetch dynamically imported module',
    );
    const tag = page.run('document.createElement("script")');
    const heard = new Promise(r => {
      tag.onload = () => r('load');
      tag.onerror = () => r('error');
    });
    tag.setAttribute('src', '/vendor/pdfjs/no-such-file.js');
    page.run('document.head').appendChild(tag);
    await expect(heard).resolves.toBe('error');
    expect(page.fetched).toEqual(['../vendor/pdfjs/no-such-file.js', '/vendor/pdfjs/no-such-file.js']);
  });

  it('a file that throws as it runs: the import rejects with its error, and again with the same one', async () => {
    const page = openStudentPage({ leaveOut: ['s/questionnaire.ts'] });
    page.run('StudentPage.addScreens = function () { throw new Error("no screens today"); }');
    const first = importIn(page, 's/student.ts', './questionnaire.ts');
    await expect(first).rejects.toThrow('no screens today');
    await expect(importIn(page, 's/student.ts', './questionnaire.ts')).rejects.toThrow('no screens today');
    expect(page.fetched).toEqual(['questionnaire.ts']);
  });
});

describe('whenScreensAreIn (s/student.ts): screen files an older copy of index.html lacks', () => {
  it('fetches each one missing by import(), one after the other in the page order, then goes on', async () => {
    const page = openStudentPage({ leaveOut: SCREENS });
    const seen = [];
    page.net.fail = src => (seen.push([src, page.fetched.slice()]), false);
    await screensIn(page);
    expect(seen).toEqual([
      ['questionnaire.ts', ['questionnaire.ts']],
      ['app.ts', ['questionnaire.ts', 'app.ts']],
      ['assignments.ts', ['questionnaire.ts', 'app.ts', 'assignments.ts']],
    ]);
    expect(page.run('document.head.querySelectorAll("script").length')).toBe(0);
  });

  it('goes on when an import fails, and still fetches the rest', async () => {
    const page = openStudentPage({ leaveOut: SCREENS });
    page.net.fail = src => src === 'questionnaire.ts';
    await screensIn(page);
    expect(page.fetched).toEqual(['questionnaire.ts', 'app.ts', 'assignments.ts']);
  });

  it('goes on when every import fails', async () => {
    const page = openStudentPage({ leaveOut: SCREENS });
    page.net.fail = () => true;
    await screensIn(page);
    expect(page.fetched).toEqual(['questionnaire.ts', 'app.ts', 'assignments.ts']);
  });

  it('with every screen file in, goes on at once and fetches nothing', () => {
    const page = openStudentPage();
    let went = false;
    page.T.whenScreensAreIn(() => (went = true));
    expect(went).toBe(false); // not before the page is read
    page.fireDocument('DOMContentLoaded');
    expect(went).toBe(true);
    expect(page.fetched).toEqual([]);
  });
});

describe('loadDemoTemplates (s/student.ts): Demo Mode questionnaires', () => {
  it('fetches the templates by import() and goes on once they are in', async () => {
    const page = openStudentPage();
    await new Promise(done => page.run('StudentPage').loadDemoTemplates(done));
    expect(page.fetched).toEqual(['../shared/questionnaire-templates.ts']);
    expect(page.run('typeof QUESTIONNAIRE_TEMPLATES')).toBe('object');
  });

  it('goes on when the import fails, and fetches again next time', async () => {
    const page = openStudentPage();
    page.net.fail = () => true;
    await new Promise(done => page.run('StudentPage').loadDemoTemplates(done));
    expect(page.run('typeof QUESTIONNAIRE_TEMPLATES')).toBe('undefined');
    page.net.fail = () => false;
    await new Promise(done => page.run('StudentPage').loadDemoTemplates(done));
    expect(page.fetched).toEqual(['../shared/questionnaire-templates.ts', '../shared/questionnaire-templates.ts']);
    expect(page.run('typeof QUESTIONNAIRE_TEMPLATES')).toBe('object');
  });
});
