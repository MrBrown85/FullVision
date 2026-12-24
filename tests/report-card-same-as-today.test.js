/**
 * What a printed report says of a student's grades (data-api/reportCard.ts, features/print-reports/model/) against
 * today's One Report, really drawn (teacher/report-one.ts): made-up classes, every student in every report. The same
 * words and figures in the same places. It goes when the old page does.
 */
import './setup.js';
import { parseHTML } from 'linkedom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { readReportCard } from '../data-api/reportCard.ts';
import { firstReportChoices } from '../features/print-reports/model/choices.ts';
import { readReportParts } from '../features/print-reports/model/parts.ts';

const old = {};
beforeAll(() => {
  old.document = globalThis.document;
  globalThis.document = parseHTML('<html><body></body></html>').document;
});
afterAll(() => {
  vi.useRealTimers();
  globalThis.document = old.document;
});

/** The same numbers every run, so a failure can be run again. */
function chance(seed) {
  let at = (seed * 48271 ** 2) % 2147483647;
  const next = () => (at = (at * 48271) % 2147483647) / 2147483647;
  const pick = list => list[Math.floor(next() * list.length)];
  return { next, pick, some: (list, share) => list.filter(() => next() < share) };
}

const SCHOOL = REPORTING_TERM_PRESETS.schools.find(({ id }) => id === 'earlmarriott').terms;
const TERMS = {
  none: [],
  own: [
    { ordinal: 1, label: 'Fall', starts_on: '2026-09-08', ends_on: '2026-11-27' },
    { ordinal: 2, label: 'Term 2', starts_on: '2026-11-30', ends_on: '2027-02-26' },
    { ordinal: 3, label: 'Term 3', starts_on: '2027-03-01', ends_on: '2027-06-24' },
  ],
  school: SCHOOL.map(({ label, starts_on, ends_on }, i) => ({ ordinal: i + 1, label, starts_on, ends_on })),
};
const STYLES = ['proficiency', 'letter', 'both'];
/** In the first term, the second, the third and after the year; and none. The last day of a term counts in it. */
const DAYS = ['2026-09-20', '2026-10-15', '2026-11-27', '2026-12-10', '2027-01-20', '2027-04-02', '2027-07-01', ''];
const SECTIONS = ['s1', 's2', 's3', 's4', 's5', 's6'];
const RUBRIC = {
  id: 'R1',
  name: 'Lab',
  criteria: ['t1', 't4'].map((tag, i) => ({
    id: `C${i}`,
    name: tag,
    competencyId: tag,
    tagIds: [tag],
    displayOrder: i,
  })),
};

const sectionOf = (id, i, groupId) => ({
  id,
  subject: 'sub',
  name: `Section ${id}`,
  shortName: `Short ${id}`,
  groupId,
  // The last has no label of its own, so its section's name prints.
  tags: [{ id: `t${i + 1}`, label: i === 5 ? '' : `Competency ${id}` }],
});

function makeWork({ pick }, i) {
  const kind = pick(['level', 'level', 'rubric', 'points', 'points', 'complete', 'dibels']);
  return {
    id: `a${i}`,
    title: `${pick(['Lab', 'Quiz', 'Essay'])} ${i}`,
    date: pick(DAYS),
    type: 'summative',
    tagIds: kind === 'rubric' ? ['t1', 't4'] : [pick(['t1', 't2', 't3']), pick(['t4', 't5', 't6'])],
    categoryId: pick(['c0', 'c1', 'c2', null, 'gone']),
    scoreMode: { points: 'points', complete: 'complete', dibels: 'dibels' }[kind] ?? 'proficiency',
    ...(kind === 'points' && { maxPoints: pick([7.5, 10, 20]) }),
    ...(kind === 'rubric' && { rubricId: 'R1' }),
  };
}

function entriesOf({ pick, next }, { id, date, scoreMode, rubricId, tagIds, maxPoints }) {
  if (next() < 0.2) return [];
  const own = scoreMode === 'points' && next() < 0.2 ? { outOf: 8 } : {};
  const shared = scoreMode === 'complete' ? pick([0, 1]) : pick([0, 0.1, 0.45, 0.8, 1, 1.1]);
  return (rubricId ? ['C0', 'C1'] : tagIds).map(tagId => {
    const level = pick([1, 2, 3, 4]);
    const score = { points: Math.round(shared * (maxPoints ?? 0) * 4) / 4, complete: shared }[scoreMode] ?? level;
    const mod = scoreMode === 'proficiency' ? normalizeScoreMod(level, pick([-1, 0, 1])) : 0;
    return { assessmentId: id, tagId, score, mod, date, type: 'summative', note: '', ...own };
  });
}

let classes = 0;
/** A new class each time, and new students: the door keeps what it has read until a change is told. */
function makeClass(seed, terms, gradingSystem, made = {}) {
  const CID = `card-${(classes += 1)}`;
  const by = chance(seed);
  const { pick, next, some } = by;
  COURSES[CID] = { id: CID, name: 'Made Up 10', gradingSystem, gradeLevel: '10', block: pick(['A', '']) };
  const hasFolders = next() < 0.7;
  _cache.learningMaps[CID] = {
    subjects: [{ id: 'sub', name: 'Science' }],
    competencyGroups: hasFolders
      ? ['g0', 'g1', 'g2', 'empty'].map((id, i) => ({
          id,
          name: `Folder ${id}`,
          sortOrder: i,
          countsAsOne: next() < 0.6,
        }))
      : [],
    sections: SECTIONS.map((id, i) => sectionOf(id, i, hasFolders ? pick(['g0', 'g1', 'g2', null]) : null)),
    _customized: true,
    _version: 1,
  };
  const students = ['x', 'y', 'z'].map(id => `${CID}-${id}`);
  _cache.students[CID] = students.map((id, i) => ({
    id,
    firstName: ['Anastasia', 'Ben', 'Cy'][i],
    preferred: ['Ana', '', 'Cy'][i],
    lastName: `Number ${i}`,
    studentNumber: pick(['', '100200']),
  }));
  _cache.categories[CID] = ['Labs', 'Tests & Quizzes', 'Other'].map((name, i) => ({
    id: `c${i}`,
    name,
    weight: [0, 40, 60][i],
    calcMode: pick(['points', 'percent']),
  }));
  _cache.rubrics[CID] = [RUBRIC];
  const work = Array.from({ length: made.work ?? 16 }, (_, i) => makeWork(by, i));
  _cache.assessments[CID] = work;
  _cache.statuses[CID] = {};
  _cache.scores[CID] = {};
  _cache.gradeReturns[CID] = {};
  _cache.overrides[CID] = {};
  _cache.termRatings[CID] = {};
  for (const sid of students) {
    // The last has no marks at all.
    _cache.scores[CID][sid] = sid.endsWith('z') ? [] : work.flatMap(piece => entriesOf(by, piece));
    if (sid.endsWith('z')) continue;
    for (const { id } of work) {
      const status = pick([null, null, null, null, 'NS', 'EXC', 'LATE']);
      if (status) _cache.statuses[CID][`${sid}:${id}`] = status;
    }
    // Undated, before Report 1's last day, on it, and after it.
    _cache.overrides[CID][sid] = Object.fromEntries(
      some(SECTIONS, 0.3).map(id => [
        id,
        {
          level: pick([1, 2, 3, 4]),
          reason: `Private reason for ${sid}`,
          date: pick(['', '2026-10-01', '2026-11-27', '2027-01-05']),
        },
      ]),
    );
    _cache.termRatings[CID][sid] = Object.fromEntries(
      [1, 2].map(n => [`term-${n}`, { reportingBasis: pick(['grade', 'grade', 'ie', 'language_goals', 'iep_goals']) }]),
    );
  }
  _cache.courseConfigs[CID] = {
    calcMethod: pick(['average', 'mostRecent', 'highest']),
    foldersCountAsOne: next() < 0.8,
    reportingTerms: TERMS[terms],
    ...(made.holds && { student_page_enabled: true, return_grades: 'on_return' }),
  };
  if (made.holds)
    for (const { id } of work)
      _cache.gradeReturns[CID][id] = Object.fromEntries(
        some(students, 0.4).map(sid => [sid, { is_draft: true, returned_at: null, returned_copy: null }]),
      );
  clearProfCache();
  return CID;
}

/** One way of setting up the parts, for both: today's own names for each choice, and the new ones. */
function makeChoices(seed, CID) {
  const { pick, next, some } = chance(seed);
  const yes = share => next() < share;
  const first = firstReportChoices();
  const [rows, oldRows] = pick([
    ['as graded', 'auto'],
    ['folders', 'group'],
    ['competencies', 'each'],
  ]);
  const [range, oldRange] = pick([
    ['year', 'all'],
    ['term', 'term'],
    ['last 10', 'last10'],
  ]);
  const { sections, competencyGroups } = _cache.learningMaps[CID];
  const competencies = {
    rows,
    order: pick(['curriculum', 'lowest first']),
    withNoEvidence: yes(0.5),
    overall: yes(0.8),
    percent: yes(0.7),
    leftOff: some(sections, 0.15).map(({ id }) => id),
    foldersLeftOff: some(competencyGroups, 0.15).map(({ id }) => id),
  };
  const named = [
    ...sections.filter(({ id }) => competencies.leftOff.includes(id)).map(({ name, tags }) => tags[0].label || name),
    ...competencyGroups.filter(({ id }) => competencies.foldersLeftOff.includes(id)).map(({ name }) => name),
  ];
  const assessments = {
    organize: pick(['list', 'category', 'month']),
    order: pick(['oldest', 'newest']),
    range,
    notYetAssessed: yes(0.7),
    onlyMissing: yes(0.2),
    twoColumns: yes(0.3),
    numbers: yes(0.5),
    date: yes(0.8),
    category: yes(0.8),
    // Only a Letter class is offered Score. Left off on its own in any other, today's page drops the Result by mistake.
    score: COURSES[CID].gradingSystem !== 'letter' || yes(0.8),
    percent: yes(0.8),
    categoryGrades: yes(0.7),
    leftOff: some(_cache.assessments[CID], 0.15).map(({ id }) => id),
  };
  const letterhead = {
    ...first.letterhead,
    school: yes(0.7),
    teacher: yes(0.7),
    termDates: yes(0.7),
    studentNumber: yes(0.7),
    name: pick(['preferred', 'first']),
    studentPageCode: yes(0.5),
  };
  const model = ReportOne.fromSetup('report-card');
  model.options = {
    header: {
      school: letterhead.school,
      teacher: letterhead.teacher,
      dates: letterhead.termDates,
      studentNumber: letterhead.studentNumber,
      name: letterhead.name,
      studentPage: letterhead.studentPageCode,
    },
    proficiency: {
      rows: oldRows,
      order: competencies.order === 'lowest first' ? 'lowest' : 'curriculum',
      noEvidence: competencies.withNoEvidence ? 'show' : 'hide',
      overall: competencies.overall,
      score: competencies.percent,
      word: false,
    },
    assessments: {
      ...assessments,
      range: oldRange,
      ungraded: assessments.notYetAssessed,
      missingOnly: assessments.onlyMissing,
      columns: assessments.twoColumns ? 'two' : 'one',
      catGrade: assessments.categoryGrades,
    },
  };
  model.removed = { proficiency: named, assessments: assessments.leftOff };
  return { choices: { letterhead, competencies, assessments }, model };
}

/* ── Today's page, read back from what it draws ── */

const stage = () => ({
  innerHTML: '',
  firstChild: { offsetHeight: 50 },
  querySelectorAll: () => [],
});
const text = el => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const texts = (el, selector) => [...el.querySelectorAll(selector)].map(text);
const cells = row => [...row.children].map(text);

function drawnRow(row) {
  if (row.classList.contains('report-ct-group')) return `# ${text(row)}`;
  const [name, , now] = [...row.children].map(text);
  return `${name} | ${now}`;
}

function drawnStanding(box) {
  const rows = [...box.querySelectorAll('table.report-prof tbody tr')];
  if (!rows.length && !box.querySelector('table')) return null;
  const overall = rows.find(row => row.classList.contains('report-prof-overall'));
  return {
    // A long table prints side by side, under two headings.
    nameTitle: texts(box, 'thead th')[0],
    overall: overall ? drawnRow(overall) : null,
    rows: rows.filter(row => row !== overall).map(drawnRow),
  };
}

function drawnList(box) {
  if (!box.querySelector('.report-block-title')) return null;
  const heads = [...box.querySelectorAll('.gr-ghead')];
  const lines = [...box.querySelectorAll('.gr-ghead, .gr-row:not(.gr-head)')].map(el =>
    heads.includes(el)
      ? `# ${texts(el, 'span').join(' / ')}`
      : [el.getAttribute('data-row'), el.classList.contains('gr-missing'), ...cells(el)],
  );
  return {
    title: text(box.querySelector('.report-block-title')),
    columns: box.querySelector('.gr-head') ? cells(box.querySelector('.gr-head')) : null,
    none: text(box.querySelector('.gr-none')),
    // The second column starts by repeating its group's heading, which is layout.
    lines: lines.filter(line => !String(line).endsWith(' (continued)')),
  };
}

function drawToday(CID, model, report, name) {
  const ctx = { termId: `term-${report}`, termLabel: name };
  return getStudents(CID).map(student => {
    setActiveTerm(CID, report);
    const box = key => {
      const made = document.createElement('div');
      made.innerHTML = ReportOne.partHtml(model, key, CID, student, ctx, stage());
      return made;
    };
    const top = box('header');
    const continued = document.createElement('div');
    continued.innerHTML = ReportBlocks.renderContinuedLine(CID, student, model.options.header);
    const grid = [...box('category-summary').querySelectorAll('.gr-row')].map(cells);
    const drawn = {
      title: text(top.querySelector('.report-course-title')),
      name: text(top.querySelector('.report-student-name')),
      details: texts(top, '.report-header-k + span'),
      labels: texts(top, '.report-header-k'),
      hasCode: top.querySelector('.report-code-qr') !== null,
      continued: text(continued),
      grade: texts(box('course-grade'), '.gr-term > span'),
      categories: grid.length ? grid : null,
      standing: drawnStanding(box('proficiency')),
      list: drawnList(box('assessments')),
    };
    setActiveTerm(CID, null);
    return drawn;
  });
}

/* ── The new parts, in the same shape ── */

function listShown(list) {
  if (!list) return null;
  const isEmpty = list.groups.length === 0;
  return {
    title: list.title,
    columns: isEmpty ? null : list.columns.map(({ title }) => title),
    none: isEmpty ? `None ${list.noneAsOf}` : '',
    lines: list.groups.flatMap(({ heading, grade, rows }) => [
      ...(heading ? [`# ${[heading, grade].filter(Boolean).join(' / ')}`] : []),
      // Missing Work's rows can't be left off, so today's name no piece. Each title is only one piece's.
      ...rows.map(row => [list.title === 'Missing Work' ? null : row.id, row.status === 'missing', ...row.cells]),
    ]),
  };
}

function shown({ parts }) {
  const { letterhead, courseGrade, categories, competencies } = parts;
  const heads = categories && ['Category', categories.hasWeights && 'Weight', 'Assessments', categories.gradeTitle];
  return {
    title: letterhead.title,
    name: letterhead.name,
    details: letterhead.details.map(({ value }) => value),
    labels: letterhead.details.map(({ label }) => label),
    hasCode: letterhead.hasStudentPageCode,
    continued: parts.continuedLine,
    grade: [courseGrade.label, courseGrade.grade],
    categories: categories && [
      heads.filter(Boolean),
      ...categories.rows.map(row => [row.name, ...(row.weight ? [row.weight] : []), `${row.assessments}`, row.grade]),
    ],
    standing: competencies && {
      nameTitle: competencies.nameTitle,
      overall: competencies.overall && `Overall | ${competencies.overall}`,
      rows: competencies.groups.flatMap(({ heading, rows }) => [
        ...(heading ? [`# ${heading}`] : []),
        ...rows.map(({ name, count, now }) => `${[name, count].filter(Boolean).join(' · ')} | ${now}`),
      ]),
    },
    list: listShown(parts.assessments),
  };
}

const REPORTS = [1, 2, 3];
const at = day => vi.useFakeTimers({ now: new Date(`${day}T19:00:00Z`), toFake: ['Date'] });

/** Both, for one class: every report, each under its own choices. Mine first: today's page saves some of what it draws. */
function both(CID, seed) {
  const setups = REPORTS.map(report => ({ report, ...makeChoices(seed * 10 + report, CID) }));
  const students = getStudents(CID).map(({ id }) => id);
  const read = setups.map(({ report, choices }) =>
    students.map(id => shown(readReportParts(CID, id, report, `Term ${report}`, choices))),
  );
  const today = setups.map(({ report, model }) => drawToday(CID, model, report, `Term ${report}`));
  return { read, today };
}

const SEEDS = Array.from({ length: Number(process.env.CARD_SEEDS) || 12 }, (_, i) => i + 1);
const KINDS = STYLES.flatMap(style => Object.keys(TERMS).map(terms => [style, terms]));

describe('the same words and figures as today’s report', () => {
  it.each(KINDS)(
    '%s, terms %s (S1-S4 S6 S10-S12 S14 S19 S20 S22 S24 S31 S32 T1 T2 T5-T7 T10-T12 T24 T28-T31 T33 T35 T36 T38)',
    (style, terms) => {
      for (const seed of SEEDS) {
        // Inside the second term, and once the year is over, when IE turns to F.
        at(seed % 3 ? '2027-01-10' : '2027-07-05');
        const CID = makeClass(seed, terms, style);
        const { read, today } = both(CID, seed);
        expect(read, `class ${seed}`).toEqual(today);
      }
    },
  );

  it.each(STYLES)('%s, in a class that holds grades: no draft in any of these parts', style => {
    at('2027-01-10');
    for (const seed of SEEDS) {
      const CID = makeClass(seed, 'own', style, { holds: true });
      const { read, today } = both(CID, seed);
      expect(read, `class ${seed}`).toEqual(today);
    }
  });
});

it('gives the Ministry’s wording today’s legend prints, and none to a Letter class (S18)', () => {
  const box = document.createElement('div');
  for (const style of STYLES) {
    const CID = makeClass(1, 'own', style);
    const { parts } = readReportParts(CID, getStudents(CID)[0].id, 1, 'Term 1', firstReportChoices());
    box.innerHTML = ReportLegend.html({ descriptors: true }, CID);
    const today = [...box.querySelectorAll('.report-legend-item')].map(item => ({
      level: text(item.querySelector('.report-legend-word')),
      key: text(item.querySelector('.report-legend-key')),
      meaning: text(item.querySelector('.report-legend-desc')).replace(/^\w+ /, ''),
    }));
    expect(parts.legend).toEqual(style === 'letter' ? [] : today);
  }
});

it('gives a Proficiency class no percent, and no figure behind a word, in anything it answers', () => {
  for (const seed of SEEDS) {
    const CID = makeClass(seed, 'own', 'proficiency');
    for (const { id } of getStudents(CID)) {
      const { card } = readReportCard(CID, id, 2);
      expect(JSON.stringify(card)).not.toContain('%');
      const levels = [...card.loose, ...card.folders, ...card.folders.flatMap(({ competencies }) => competencies)];
      expect(levels.every(({ sortsBy }) => sortsBy === null || Number.isInteger(sortsBy))).toBe(true);
    }
  }
});

/* ── What the made-up classes hold: a comparison of nothing would pass too. */
it('the classes above hold every case they are for', () => {
  const said = [];
  for (const [style, terms] of KINDS)
    for (const seed of SEEDS) {
      at(seed % 3 ? '2027-01-10' : '2027-07-05');
      const CID = makeClass(seed, terms, style);
      said.push(...both(CID, seed).read.flat());
    }
  const grades = said.map(({ grade }) => grade[1]);
  const kinds = [/^—$/, /^IE$/, /^No Letter Grade$/, /^IE \d/, /^F \d/, /^\w+ · [ABC]/, /^[ABC]\S* \d+/];
  expect(kinds.filter(kind => !grades.some(grade => kind.test(grade)))).toEqual([]);
  const printed = JSON.stringify(said);
  const words = ['Undated', 'No Category', 'Other Competencies', 'Missing', 'Excused', 'Late', 'None As of', '"Group"'];
  const marks = ['"Complete"', '"Incomplete"', ' / 8"', '"Developing +"', ' · 1 competency |', 'Earl Marriott'];
  expect([...words, ...marks].filter(each => !printed.includes(each))).toEqual([]);
  expect(printed).not.toContain('Private reason');
});

describe('what the read answers when it can’t say', () => {
  const cardOf = (CID, id) => readReportCard(CID, id ?? getStudents(CID)[0].id, 1);

  it('two courses taught as one: nothing, and says so', () => {
    const CID = makeClass(1, 'own', 'both');
    _cache.learningMaps[CID] = { ..._cache.learningMaps[CID], subjects: [{ id: 'sub' }, { id: 'other' }] };
    clearProfCache();
    expect(cardOf(CID)).toEqual({ state: 'combined', card: null });
  });

  it('a student who isn’t in the class: nothing', () => {
    const CID = makeClass(1, 'own', 'both');
    expect(cardOf(CID, 'someone-else')).toEqual({ state: 'not found', card: null });
  });

  it('which grades are drafts not in yet: coming, never a report with no marks', () => {
    const CID = makeClass(1, 'own', 'both', { holds: true });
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

  it('a class that could not be loaded: failed, never a report with no marks', () => {
    const CID = makeClass(1, 'own', 'both');
    _loadError[CID] = true;
    try {
      expect(cardOf(CID)).toEqual({ state: 'failed', card: null });
    } finally {
      delete _loadError[CID];
    }
    expect(cardOf(CID).state).toBe('here');
  });

  it('leaves the term in view, and the grade on screen, as they were', () => {
    const CID = makeClass(1, 'own', 'both');
    const [{ id }] = getStudents(CID);
    setActiveTerm(CID, 3);
    const before = studentGradeSummary(CID, id).text;
    cardOf(CID);
    expect([getActiveTerm(CID).ordinal, studentGradeSummary(CID, id).text]).toEqual([3, before]);
    setActiveTerm(CID, null);
  });
});
