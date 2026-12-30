/**
 * What a printed report says of a student's grades (data-api/reportCard.ts, features/print-reports/model/) against
 * today's One Report, really drawn (shared/report-one.ts): made-up classes, every student in every report, and again
 * after a real save. The same words and figures in the same places. FC_RUNS sets how many classes. It goes when the old
 * page does. How a report reads while its class loads is tests/report-card-loading.test.js.
 */
import './setup.js';
import { parseHTML } from 'linkedom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { readReportCard } from '../data-api/reportCard.ts';
import { firstReportChoices } from '../features/print-reports/model/choices.ts';
import { standingsShown } from '../features/print-reports/model/competencies.ts';
import { facts } from '../features/print-reports/model/facts.ts';
import { LABELS } from '../features/print-reports/model/labels.ts';
import { readReportParts } from '../features/print-reports/model/parts.ts';
import { progress } from '../features/print-reports/model/said.ts';
import { choose } from '../features/print-reports/model/setup.ts';
import { madeSaid, madeSetup } from '../features/print-reports/tests/made.ts';
import { makeClass, STYLES } from './helpers/report-card-classes.js';
import { text } from './helpers/report-card-drawn.js';

const RUNS = Number(process.env.FC_RUNS) || 150;
const SEEDS = Array.from({ length: RUNS }, (_, i) => i + 1);
const A_FEW = SEEDS.slice(0, 12);

const old = { document: globalThis.document, isDemoMode: globalThis.isDemoMode };
beforeAll(() => {
  globalThis.document = parseHTML('<html><body></body></html>').document;
  globalThis.isDemoMode = () => true; // a quiz's answers are kept on this device
});
afterAll(() => {
  vi.useRealTimers();
  Object.assign(globalThis, old);
  localStorage.clear();
});

/** Inside the second term, and once the year is over, when IE turns to F. */
const setTheDay = seed => {
  const now = new Date(seed % 4 ? '2027-01-10T19:00:00Z' : '2027-07-05T19:00:00Z');
  vi.useFakeTimers({ now, toFake: ['Date'] });
};

/* ── What the made-up classes must reach between them, or the test proves less than it says. ── */

/* ── Drafts ── */

/** The class's reports, the last one, with no id of the class's in them. */
const cardsOf = (seed, drafts) => {
  const CID = makeClass(seed, { drafts, size: 3 });
  return getStudents(CID).map(({ id }) => JSON.stringify(readReportCard(CID, id, 3).card.work));
};

describe('a grade not returned yet', () => {
  /** In how many of the classes some student's report says something else. By chance one may have no mark to hold back. */
  const differing = (one, two) =>
    A_FEW.filter(seed => cardsOf(seed, one).some((work, i) => work !== cardsOf(seed, two)[i])).length;

  it('is on no report: some student’s says something else once the drafts are taken away', () => {
    setTheDay(1);
    expect(differing('never returned', null)).toBeGreaterThan(9);
  });

  it('leaves the mark it went home with before: neither the new one, nor none', () => {
    setTheDay(1);
    expect(differing('returned before', null)).toBeGreaterThan(9);
    expect(differing('returned before', 'never returned')).toBeGreaterThan(9);
  });
});

/* ── What the owner decided, and what each class prints ── */

it('Strongest now and Next focus print a figure that is true of every competency they name, and the end one (S15)', () => {
  setTheDay(1);
  const { competencies: choices } = firstReportChoices();
  const percentOf = ({ now }) => Number(/(\d+)%/.exec(now)?.[1]);
  for (const style of STYLES) {
    let several = 0;
    for (const seed of SEEDS.slice(0, 40)) {
      const CID = makeClass(seed, { style });
      for (const { id } of getStudents(CID)) {
        const { card } = readReportCard(CID, id, 2);
        const rows = standingsShown(card, choices).filter(({ now }) => now);
        for (const { title, words } of facts(card, choices)) {
          const way = title === 'Strongest now:' ? 1 : -1;
          const reads = row => (style === 'proficiency' ? row.sortsBy : percentOf(row));
          const [end] = [...rows].sort((a, b) => way * (reads(b) - reads(a)));
          const named = words.slice(0, words.indexOf(` ${end.now}.`)).split(/, and |, | and /);
          const tied = rows.filter(({ now }) => now === end.now).map(({ name }) => name);
          expect(tied, `${style} ${seed}: ${words}`).toEqual(expect.arrayContaining(named));
          expect(named).toHaveLength(Math.min(3, tied.length));
          if (named.length > 1) several++;
        }
      }
    }
    expect(several, style).toBeGreaterThan(0);
  }
});

it('Highest now and Lowest now follow the competency that prints the highest or lowest, today’s where a percent prints (S27)', () => {
  setTheDay(1);
  const box = document.createElement('div');
  const figureOf = ({ now, sortsBy }) => Number(/(\d+)%/.exec(now)?.[1] ?? sortsBy);
  for (const style of STYLES)
    for (const seed of SEEDS.slice(0, 40)) {
      const CID = makeClass(seed, { style, terms: 'own' });
      setActiveTerm(CID, 2);
      for (const student of getStudents(CID)) {
        const { card } = readReportCard(CID, student.id, 2);
        const all = [...card.folders.flatMap(({ competencies }) => competencies), ...card.loose].filter(
          ({ now }) => now,
        );
        for (const [area, end] of Object.entries({ highest: Math.max, lowest: Math.min })) {
          const setup = choose(madeSetup('conference-pack'), 'progress', 'area', area);
          const found = progress(card, madeSaid(), setup);
          box.innerHTML = ReportBlocks.renderBlockProgress(CID, student, { termId: 'term-2' }, { area });
          const title = text(box.querySelector('.report-block-title'));
          const about = `${style} ${seed} ${area}: ${found?.name}, today ${title}`;
          expect(Boolean(found), about).toBe(title !== '');
          if (!found) continue;
          const figure = figureOf(all.find(({ name }) => name === found.name));
          expect(figure, about).toBe(end(...all.map(figureOf)));
          if (style !== 'proficiency') expect(title, about).toContain(found.name);
        }
      }
      setActiveTerm(CID, null);
    }
});

it('a report that says IE, or No Letter Grade, still prints its category grades and percents', () => {
  setTheDay(1);
  const kept = { ie: 'IE', language_goals: 'No Letter Grade' };
  for (const style of ['letter', 'both'])
    for (const [reportingBasis, said] of Object.entries(kept)) {
      const CID = makeClass(2, { style, terms: 'own', size: 3, drafts: null });
      const [{ id }] = getStudents(CID);
      const first = firstReportChoices();
      const grades = basis => {
        _cache.termRatings[CID][id] = { 'term-2': { reportingBasis: basis } };
        return readReportParts(CID, id, 2, 'Term 2', first).parts;
      };
      const parts = grades(reportingBasis);
      expect(parts.courseGrade.grade).toContain(said);
      const percents = parts.assessments.groups[0].rows.filter(({ cells }) => cells.some(cell => /^\d+%$/.test(cell)));
      expect(percents.length).toBeGreaterThan(2);
      const printed = parts.categories.rows.filter(({ grade }) => /\d%/.test(grade));
      expect(printed.length).toBeGreaterThan(1);
    }
});

it('gives the Ministry’s wording today’s legend prints, and none to a Letter class (S18)', () => {
  const box = document.createElement('div');
  for (const style of STYLES) {
    const CID = makeClass(1, { style });
    const { parts } = readReportParts(CID, getStudents(CID)[0].id, 1, 'Term 1', firstReportChoices());
    box.innerHTML = ReportLegend.html({ descriptors: true }, CID);
    const today = [...box.querySelectorAll('.report-legend-item')].map(item => ({
      level: text(item.querySelector('.report-legend-word')),
      key: text(item.querySelector('.report-legend-key')),
      meaning: text(item.querySelector('.report-legend-desc')).replace(/^\w+ /, ''),
    }));
    expect(parts.legend).toEqual(style === 'letter' ? [] : today);
    if (style !== 'letter') expect(text(box.querySelector('.report-legend-title'))).toBe(LABELS.legend);
  }
});

it('gives a Proficiency class no percent, and no figure behind a word, in anything it answers', () => {
  for (const seed of A_FEW) {
    const CID = makeClass(seed, { style: 'proficiency' });
    for (const { id } of getStudents(CID)) {
      const { card } = readReportCard(CID, id, 2);
      expect(JSON.stringify(card)).not.toContain('%');
      const levels = [...card.loose, ...card.folders, ...card.folders.flatMap(({ competencies }) => competencies)];
      expect(levels.every(({ sortsBy }) => sortsBy === null || Number.isInteger(sortsBy))).toBe(true);
    }
  }
});

describe('what the read answers when it can’t say', () => {
  const cardOf = (CID, id) => readReportCard(CID, id ?? getStudents(CID)[0].id, 1);

  it('a student who isn’t in the class: nothing', () => {
    const CID = makeClass(1, { terms: 'own' });
    expect(cardOf(CID, 'someone-else')).toEqual({ state: 'not found', card: null });
  });

  it('which grades are drafts not in yet: coming, never a report with no marks', () => {
    const CID = makeClass(1, { drafts: 'both' });
    const real = window.getReturnedScores;
    window.getReturnedScores = () => {
      throw Object.assign(new Error('not loaded'), { code: 'RETURNED_NOT_LOADED' });
    };
    try {
      expect(cardOf(CID)).toEqual({ state: 'coming', card: null });
    } finally {
      window.getReturnedScores = real;
    }
    expect(cardOf(CID).state).toBe('here');
  });

  it('leaves the term in view, and the grade on screen, as they were', () => {
    const CID = makeClass(1, { terms: 'own' });
    const [{ id }] = getStudents(CID);
    setActiveTerm(CID, 3);
    const before = studentGradeSummary(CID, id).text;
    cardOf(CID);
    expect([getActiveTerm(CID).ordinal, studentGradeSummary(CID, id).text]).toEqual([3, before]);
    setActiveTerm(CID, null);
  });
});
