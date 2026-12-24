/**
 * What a printed report says of a student's grades (data-api/reportCard.ts, features/print-reports/model/) against
 * today's One Report, really drawn (teacher/report-one.ts): made-up classes, every student in every report, and again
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
import { CHANGES, kindOf, makeChoices, makeClass, METHODS, STYLES } from './helpers/report-card-classes.js';
import { beforeIsCompared, drawToday, shown, text } from './helpers/report-card-drawn.js';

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

const REPORTS = [1, 2, 3];
/** Inside the second term, and once the year is over, when IE turns to F. */
const setTheDay = seed => {
  const now = new Date(seed % 4 ? '2027-01-10T19:00:00Z' : '2027-07-05T19:00:00Z');
  vi.useFakeTimers({ now, toFake: ['Date'] });
};

/** Both, for one class: every report, each under its own choices. Each goes first in half the classes, so neither lives off
 * what the other has read. The term another page left in view is still there after. */
function both(CID, seed, setups) {
  const names = getStudents(CID).map(({ id }) => id);
  const inView = getActiveTerm(CID);
  const read = () => {
    const mine = setups.map(({ report, choices }) =>
      names.map(id => shown(readReportParts(CID, id, report, `Term ${report}`, choices))),
    );
    expect(getActiveTerm(CID), 'the term in view').toEqual(inView);
    return mine;
  };
  const draw = () => setups.map(({ report, model }) => drawToday(CID, model, report, `Term ${report}`));
  const [mine, today] = seed % 2 ? [read(), draw()] : [draw(), read()].reverse();
  return { mine, today };
}

/* ── What the made-up classes must reach between them, or the test proves less than it says. ── */

const reached = new Set();
const everyScore = CID => Object.values(getScores(CID)).flat();
const isScored = (CID, key) => {
  const [sid, aid] = key.split(':');
  return getScores(CID)[sid]?.some(({ assessmentId }) => assessmentId === aid) ?? false;
};
const hasStatus = (CID, asked, scored) =>
  Object.entries(getAssignmentStatuses(CID)).some(([key, was]) => was === asked && isScored(CID, key) === scored);

/** Of the class itself. */
const IN_THE_CLASS = {
  'an empty class': CID => getStudents(CID).length === 0,
  'a class of one': CID => getStudents(CID).length === 1,
  'same last names': CID => getStudents(CID).filter(({ lastName }) => lastName === 'Same').length > 1,
  'a withdrawn student': CID => getWithdrawnStudents(CID).length > 0,
  'no categories': CID => getCategories(CID).length === 0,
  'two courses': CID => getSubjects(CID).length > 1 && !getCoursesCountEqually(CID),
  'two courses that count equally': CID => getCoursesCountEqually(CID),
  'a pair': CID => getAssessments(CID).some(({ pairs }) => pairs),
  'a group': CID => getAssessments(CID).some(({ groups }) => groups),
  'a rubric': CID => getAssessments(CID).some(({ rubricId }) => rubricId),
  'a term left in view': CID => getActiveTerm(CID) !== null,
  'a + or a −': CID => everyScore(CID).some(({ mod }) => mod),
  'a total of their own': CID => everyScore(CID).some(({ outOf }) => outOf),
  '0 points': CID => everyScore(CID).some(({ score }) => score === 0),
  'a level set by hand': CID => Object.values(getOverrides(CID)).some(all => Object.keys(all).length),
  'a student with no mark': CID => getStudents(CID).some(({ id }) => !getScores(CID)[id].length),
  'a level that rounds up': CID =>
    courseGradeMode(CID) !== 'letter' &&
    getStudents(CID).some(({ id }) =>
      ['s1', 's2', 's3'].some(section => {
        const level = getSectionProficiency(CID, id, section);
        return level % 1 >= 0.5 && roundLevel(level) > level;
      }),
    ),
  ...Object.fromEntries(
    ['NS', 'EXC', 'LATE'].flatMap(status => [
      [`${status} with a score`, CID => hasStatus(CID, status, true)],
      [`${status} with no score`, CID => hasStatus(CID, status, false)],
    ]),
  ),
  'a draft never returned, with a mark': CID => hasDraft(CID, row => !row.returned_copy),
  'a draft over an earlier mark': CID => hasDraft(CID, row => row.returned_copy),
};
const hasDraft = (CID, isSo) =>
  Object.entries(getGradeReturns(CID)).some(([aid, rows]) =>
    Object.entries(rows).some(([sid, row]) => row.is_draft && isSo(row) && isScored(CID, `${sid}:${aid}`)),
  );

/** Asked once a quiz has been read, which is a moment after it is first asked for. */
const hasAnswersWaiting = (CID, sid) => Boolean(GraderQuiz.work(CID, getAssessments(CID)[0].id)?.waiting[sid]);

/** Of what is printed. */
const GRADES = {
  'no grade': /^—$/,
  IE: /^IE$/,
  'IE and a figure': /^IE \d/,
  'No Letter Grade': /^No Letter Grade/,
  'F once the year is over': /^F \d/,
  'a word and a letter': /^\w+ · [ABC]/,
  'a letter alone': /^[ABC]\S* \d+/,
};
const WORDS = [
  ...['Undated', 'No Category', 'Other Competencies', 'Missing', 'Excused', 'Late', 'None As of', '"Group"'],
  ...['Report 1', 'Start of Term', '↑ Up', '↓ Down', 'Strongest now:', 'Next focus:', 'Best work:', 'Lowest work:'],
  ...['"Complete"', '"Incomplete"', ' / 8"', '"Developing +"', ' · 1 competency |', 'Earl Marriott'],
];
const WANTED = [
  'quiz answers waiting',
  ...Object.keys(IN_THE_CLASS),
  ...Object.keys(GRADES),
  ...WORDS,
  ...METHODS.map(method => `worked out by ${method}`),
  ...Object.keys(CHANGES).map(name => `after a change: ${name}`),
  'more than ten missing, with Last 10',
  'a heading today’s page leaves with nothing under it',
];

function noteReached(CID, seed, today) {
  for (const [name, isIn] of Object.entries(IN_THE_CLASS)) if (isIn(CID)) reached.add(name);
  reached.add(`worked out by ${kindOf(seed).method}`);
  const drawn = today.flat();
  const printed = JSON.stringify(drawn.map(({ said }) => said));
  for (const word of WORDS) if (printed.includes(word)) reached.add(word);
  for (const { said, hasBareHeading } of drawn) {
    if (hasBareHeading) reached.add('a heading today’s page leaves with nothing under it');
    for (const [name, grade] of Object.entries(GRADES)) if (grade.test(said.grade[1])) reached.add(name);
  }
  expect(printed).not.toContain('Private reason');
}

/** Reads both, and holds one to the other. The one difference is worked out and checked (missingWork, in the helper). */
function compare(CID, seed, setups) {
  const { mine, today } = both(CID, seed, setups);
  const withoutStart = said => {
    if (!said.standing || beforeIsCompared(CID, said.standing.titles)) return said;
    const hasChange = said.standing.titles.includes(LABELS.change);
    const bare = row =>
      row &&
      row
        .split(' | ')
        .filter((_, i) => i !== 1 && !(hasChange && i === 3))
        .join(' | ');
    return {
      ...said,
      standing: { ...said.standing, overall: bare(said.standing.overall), rows: said.standing.rows.map(bare) },
    };
  };
  const compared = (said, i, at) => {
    const bare = withoutStart(said);
    return today[at][i].hasUnevenTie && bare.standing ? { ...bare, standing: { ...bare.standing, facts: [] } } : bare;
  };
  const drawn = today.map((report, at) => report.map(({ said }, i) => compared(said, i, at)));
  expect(
    mine.map((report, at) => report.map((said, i) => compared(said, i, at))),
    `class ${seed}`,
  ).toEqual(drawn);
  for (const { missing } of today.flat()) {
    if (!missing) continue;
    expect(missing.cut, 'today’s page prints the ten newest').toEqual(missing.all.slice(-10));
    if (missing.all.length > 10) reached.add('more than ten missing, with Last 10');
  }
  return today;
}

const WITHDRAWN = { state: 'not found', card: null };

it(
  `says what today’s report says, on ${RUNS} made-up classes (S1-S4 S6 S10-S12 S14 S19-S22 S24 S31 S32 T1 T2 T5-T7 T10-T12 T24 T28-T31 T33 T35 T36 T38)`,
  { timeout: 60000 + RUNS * 1500 },
  async () => {
    const changes = Object.keys(CHANGES);
    for (const seed of SEEDS) {
      setTheDay(seed);
      const CID = makeClass(seed);
      setActiveTerm(CID, [null, 1, 2, 3][seed % 4]);
      const setups = REPORTS.map(report => ({ report, ...makeChoices(seed * 10 + report, CID) }));
      const today = compare(CID, seed, setups);
      noteReached(CID, seed, today);
      for (const { student } of getWithdrawnStudents(CID))
        expect(readReportCard(CID, student.id, 1)).toEqual(WITHDRAWN);
      await null; // what today's page has read is dropped at the end of a turn

      const [first] = getStudents(CID);
      if (!first) continue;
      const change = changes[Math.floor(seed / 2) % changes.length];
      CHANGES[change](CID, first.id);
      await null;
      if (hasAnswersWaiting(CID, first.id)) reached.add('quiz answers waiting');
      const after = compare(CID, seed, setups);
      if (JSON.stringify(after) !== JSON.stringify(today)) reached.add(`after a change: ${change}`);
    }
    expect(WANTED.filter(name => !reached.has(name))).toEqual([]);
  },
);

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
