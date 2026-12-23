/**
 * The new Print Grades (features/grades-print/) against today's (teacher/grades-print.ts) on Demo Mode's class: the same
 * pages, with the same header, titles, scores, key, column widths and row heights. It goes when the old page does.
 */
import { runInThisContext } from 'node:vm';
import './setup.js';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { readKeptPrinting, readPrintedClass } from '../data-api/printGrades.ts';
import { firstChoices } from '../features/grades-print/model/choices.ts';
import { printSheet } from '../features/grades-print/model/sheet.ts';
import { SheetPage } from '../features/grades-print/web/SheetPage.tsx';
import { appScript } from './helpers/app-source.js';
import { newBankIndex } from './helpers/bc-bank-fixture.js';

const CID = 'sci8';

beforeAll(() => {
  for (const file of ['shared/seed-data.js', 'teacher/grades-print.ts'])
    runInThisContext(appScript(file), { filename: file });
});
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 22, 15, 4) });
  window.isDemoMode = () => true;
  Object.keys(COURSES).forEach(id => _clearCourseLocalState(id));
  CURRICULUM_INDEX = newBankIndex(['SCI8']);
  seedIfNeeded();
  return () => {
    vi.useRealTimers();
    delete window.isDemoMode;
  };
});

/** The words of some HTML. Spaces are left out: each sheet breaks its lines its own way. */
const words = html => html.replace(/<[^>]+>/g, '').replace(/\s+/g, '');
const all = (html, pattern) => [...html.matchAll(pattern)].map(match => match[1]);

/** What is on each page. */
const pagesOf = (html, rowHeight) =>
  html
    .split('<section')
    .slice(1)
    .map(page => ({
      header: words(page.match(/<header[^>]*>.*<\/header>/s)[0]),
      rows: all(page, /<tr[^>]*>(.*?)<\/tr>/gs).map(row => all(row, /<t[dh][^>]*>(.*?)<\/t[dh]>/gs).map(words)),
      widths: all(page, /<col style="width:([\d.]+)in"/g),
      rowHeight: page.match(rowHeight)[1],
      key: words(page.slice(page.indexOf('</table>') + 8)),
    }));

function bothSheets(change = {}, shown = null) {
  const choices = { ...firstChoices(readKeptPrinting(CID), readPrintedClass(CID, 'points', 'all')), ...change };
  const old = GradesPrint.buildModel(CID, {
    ...choices,
    blank: choices.sheet === 'blank',
    attendance: choices.sheet === 'attendance',
    assessments: choices.work,
    shownIds: shown,
  });
  const sheet = printSheet(readPrintedClass(CID, choices.scoresAs, choices.term), choices, shown, Date.now());
  const html = sheet.pages.map(page => renderToStaticMarkup(createElement(SheetPage, { sheet, page }))).join('');
  return {
    today: pagesOf(GradesPrint.renderPages(old), /--gp-row:([\d.]+)in/),
    rebuilt: pagesOf(html, /<tbody><tr[^>]*height:([\d.]+)in/),
  };
}

const STYLES = ['proficiency', 'letter', 'both'];
const PAGES = ['letter', 'legal'].flatMap(paper => ['normal', 'compact'].map(size => ({ paper, size })));

it.each(STYLES)('prints the same Grades sheet in every kind of score and page, graded by %s (M5 M7 M9)', style => {
  COURSES[CID].gradingSystem = style;
  for (const page of PAGES)
    for (const scoresAs of ['proficiency', 'percent', 'points']) {
      const { today, rebuilt } = bothSheets({ ...page, scoresAs });
      expect(rebuilt[0].rows.length).toBeGreaterThan(10);
      expect(rebuilt).toEqual(today);
    }
});

it.each(['blank', 'attendance'])('prints the same %s sheet on every page (M2 M9 M11)', sheet => {
  for (const page of PAGES) {
    const { today, rebuilt } = bothSheets({ ...page, sheet });
    expect(rebuilt).toEqual(today);
  }
});

it('prints the same sheet for a term, for dates, and for the work a filter leaves (M3 M4)', () => {
  const work = getAssignedAssessments(CID).map(({ id }) => id);
  const pick = work.filter((id, i) => i % 3 === 0);
  const whole = bothSheets().rebuilt;
  for (const change of [
    { term: '1' },
    { term: 'custom', from: '2026-11-30', to: '2026-10-01', undated: true },
    { work: 'pick', picked: pick },
    { work: 'shown' },
  ]) {
    const { today, rebuilt } = bothSheets(change, pick);
    expect(rebuilt).toEqual(today);
    expect(rebuilt).not.toEqual(whole);
  }
});

it('prints the same students, however they are named and sorted, and the same parts (M6 M8)', () => {
  for (const change of [
    { sortBy: 'first' },
    { sortBy: 'number', students: 'number' },
    { students: 'name' },
    { finalGrade: false, average: false, late: false },
  ]) {
    const { today, rebuilt } = bothSheets(change);
    expect(rebuilt).toEqual(today);
  }
});

it('prints the same empty grid for a class with no work (M10)', () => {
  saveAssessments(CID, []);
  const { today, rebuilt } = bothSheets();
  expect(rebuilt[0].header).toContain('BlankGrid');
  expect(rebuilt).toEqual(today);
});
