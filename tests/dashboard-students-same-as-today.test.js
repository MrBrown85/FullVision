/**
 * The new Dashboard's students (features/dashboard/model/students.ts, grid.ts) against today's cards and grid
 * (teacher/dash-student-cards.ts, dash-insights.ts) on Demo Mode's class, in all three grading styles: every grade,
 * level, count and word the same, in the same order. It goes when the old page does.
 */
import { runInThisContext } from 'node:vm';
import './setup.js';
import { parseHTML } from 'linkedom';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { appSource } from './helpers/app-source.js';
import { newBankIndex } from './helpers/bc-bank-fixture.js';
import { noteChoice } from '../data-api/changes.ts';
import { readStudentsGrid } from '../features/dashboard/model/grid.ts';
import { readStudentCards } from '../features/dashboard/model/students.ts';

const CID = 'sci8';
const wasDemo = window.isDemoMode;
beforeAll(() => runInThisContext(appSource('shared/seed-data.js')));
beforeEach(() => {
  window.isDemoMode = () => true;
  CURRICULUM_INDEX = newBankIndex(['SCI8']);
  Object.keys(COURSES).forEach(cid => _clearCourseLocalState(cid));
  localStorage.clear();
  seedIfNeeded();
  setActiveTerm(CID, null);
  toggleFlag(CID, getStudents(CID)[3].id);
});
afterAll(() => {
  _clearCourseLocalState(CID);
  localStorage.clear();
  window.isDemoMode = wasDemo;
});

const textOf = el => el?.textContent.replace(/\s+/g, ' ').trim() ?? '';
const levelIn = el =>
  Number(
    /--score-(\d)|lv-(\d)/
      .exec(el?.outerHTML ?? '')
      ?.slice(1)
      .find(Boolean) ?? 0,
  );
const all = (el, selector) => [...el.querySelectorAll(selector)];
const pageOf = html => parseHTML(`<main>${html}</main>`).document;
// Two with one grade are in the class list's order there, and by last name here.
const ordered = sort =>
  DashInsights.sortStudents(CID, sortStudents([...getStudents(CID)], 'lastName', CID), sort, getFlags(CID));

function todaysCards(sort) {
  const html = DashStudentCards.renderStudentCards(
    CID,
    ordered(sort),
    getStudents(CID),
    getSections(CID),
    getAssignedAssessments(CID),
    getScores(CID),
    getFlags(CID),
  );
  return all(pageOf(html), '.dash-card').map(card => ({
    id: card.dataset.sid,
    flagged: card.classList.contains('flagged'),
    grade: textOf(card.querySelector('.dash-card-badge')),
    level: levelIn(card.querySelector('.dash-card-badge')),
    trend: card.querySelector('.dash-card-trend').getAttribute('aria-label'),
    chips: all(card, '.dash-card-seg').map(chip => [
      chip.childNodes[0].textContent,
      Number(/lv-(\d)/.exec(chip.className)?.[1] ?? 0),
      chip.getAttribute('aria-label'),
    ]),
    observed: textOf(card.querySelector('.dash-card-obs')).replace(/\s/g, ''),
    missing: textOf(card.querySelector('.dash-card-missing')).replace(/\D/g, ''),
    notAssessed: textOf(card.querySelector('.dash-card-unassessed')),
  }));
}

const rebuiltCards = sort =>
  readStudentCards(CID, '', 'all', sort).cards.map(card => ({
    id: card.id,
    flagged: card.flagged,
    grade: `${card.shape} ${card.grade}`.trim(),
    level: card.level,
    trend: card.trendWords,
    chips: card.chips.map(({ code, level, lines: [name, ...known] }) => [code, level, `${name}: ${known.join('. ')}`]),
    observed: (card.observed.words + card.observed.count).replace(/\s/g, ''),
    missing: card.missing ? String(card.missing) : '',
    notAssessed: card.notAssessed ? `${card.notAssessed} not assessed` : '',
  }));

function todaysGrid(sort) {
  const page = pageOf(DashInsights.studentGridHtml(CID, ordered(sort), getStudents(CID), sort));
  return {
    headings: all(page, 'thead th').map(th => [
      textOf(th.querySelector('.dash-sg-sort')).replace(/[↑↓]/, ''),
      th.getAttribute('aria-sort') ?? 'none',
      th.querySelector('.dash-sg-hist')?.getAttribute('aria-label') ?? '',
    ]),
    rows: all(page, 'tbody tr').map(tr => all(tr, 'th, td').map(textOf)),
    foot: all(page, 'tfoot td').map(textOf).slice(0, -1),
    key: textOf(page.querySelector('.dash-sg-legend')).replace(/\s/g, ''),
  };
}

function rebuiltGrid(sort) {
  const { headings, rows, averages, key } = readStudentsGrid(CID, '', 'all', sort);
  return {
    headings: headings.map(({ name, sorted, spokenBars }) => [name, sorted, spokenBars]),
    rows: rows.map(({ name, cells, observed }) => [
      name,
      ...cells.map(({ shape, text }) => `${shape} ${text}`.trim()),
      observed,
    ]),
    foot: averages,
    key: key.map(({ shape, name }) => shape + name.replace(/\s/g, '')).join(''),
  };
}

it.each(['proficiency', 'letter', 'both'])('shows a %s class’s students as today’s page does (Y3–Y8 Z4–Z11)', style => {
  updateCourse(CID, { gradingSystem: style });
  noteChoice();
  const column = `col:${DashInsights.columns(CID)[0].key}`;
  for (const sort of ['last-asc', 'overall-desc', 'overall-asc', 'flagged', 'obs:desc', `${column}:desc`]) {
    expect(rebuiltCards(sort), sort).toEqual(todaysCards(sort));
    expect(rebuiltGrid(sort), sort).toEqual(todaysGrid(sort));
  }
});
