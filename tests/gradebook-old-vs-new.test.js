/**
 * The new Gradebook's reads (data-api/) against today's page (teacher/page-gradebook.ts) on the same class: every cell,
 * every Overall and every Class Average must say the same thing in the same colour, in all three grading styles. It goes
 * when the old page does.
 */
import { runInThisContext } from 'node:vm';
import './setup.js';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { appScript } from './helpers/app-source.js';
import { newBankIndex } from './helpers/bc-bank-fixture.js';
import { click, mount, unmount } from './helpers/gradebook-dom.js';
import { readAssessments, readCategories } from '../data-api/assessments.ts';
import { readCompetencies, readModules } from '../data-api/competencies.ts';
import { showTerm } from '../data-api/classes.ts';
import { readCellShown, readGrade } from '../data-api/grades.ts';
import { readClassAverage, readClassOverall, readOverall } from '../data-api/overall.ts';
import { readStudents } from '../data-api/students.ts';
import { readCellWaiting, readWaiting } from '../data-api/waiting.ts';
import { cellSpoken, cellTip } from '../features/gradebook/model/cellWords.ts';
import { titleLine } from '../features/gradebook/model/columnTitle.ts';
import { chips, NO_FILTERS, shownAssessments, shownStudents } from '../features/gradebook/model/filters.ts';
import {
  FIRST_ORDER,
  inOrder,
  nextNameOrder,
  nextOverallOrder,
  overallTip,
  studentButton,
} from '../features/gradebook/model/rowOrder.ts';
import { nextShow, onlyWaiting, showChoices, showNow } from '../features/gradebook/model/waiting.ts';

const day = n => '2026-10-' + String(n).padStart(2, '0');
const work = (id, scoreMode, more) => ({ id, title: 'Work ' + id, scoreMode, tagIds: ['T1'], date: day(10), ...more });

const ASSESSMENTS = [
  work('level', 'proficiency'),
  work('two', 'proficiency', { tagIds: ['T1', 'T2'], date: day(11) }),
  work('points', 'points', { maxPoints: 10, date: day(12) }),
  work('long', 'points', { maxPoints: 45, date: day(13) }),
  work('done', 'complete', { maxPoints: 1, date: day(14) }),
  work('pairs', 'proficiency', {
    date: day(15),
    collaboration: 'pairs',
    pairs: [['s0', 's1']],
    gradedSeparately: ['s1'],
  }),
  work('nobody', 'proficiency', { date: day(16) }),
  work('draft', 'proficiency', { date: day(17), isDraft: true }),
];

/* Each student's marks: [assessment, competency, score, + or −]. s4 has none. */
const MARKS = {
  s0: [
    ['level', 'T1', 4],
    ['two', 'T1', 2],
    ['two', 'T2', 3, 1],
    ['points', 'T1', 8.5],
    ['long', 'T1', 31.5],
    ['pairs', 'T1', 3],
  ],
  s1: [
    ['level', 'T1', 3, -1],
    ['two', 'T1', 4],
    ['points', 'T1', 0],
    ['long', 'T1', 45],
    ['pairs', 'T1', 2, 1],
  ],
  s2: [
    ['level', 'T1', 1],
    ['points', 'T1', 25],
    ['long', 'T1', 12],
  ],
  s3: [
    ['level', 'T1', 2, 1],
    ['two', 'T2', 1],
    ['points', 'T1', 14],
  ],
  s4: [],
};
const STATUSES = {
  s1: { two: 'LATE', points: 'LATE' },
  s2: { two: 'NS', level: 'EXC' },
  s3: { long: 'NS', done: 'EXC' },
};
const DONE = { s0: 'complete', s1: 'incomplete', s2: 'complete' };

function seed(cid, gradingSystem) {
  COURSES[cid] = { id: cid, name: 'Science 10', gradingSystem };
  const tag = id => ({ id, code: id, label: id });
  _cache.learningMaps[cid] = {
    subjects: [{ id: 'SUB', name: 'Science' }],
    sections: ['T1', 'T2'].map(id => ({ id: 'sec' + id, subject: 'SUB', name: 'Group ' + id, tags: [tag(id)] })),
  };
  const names = ['Ava Adams', 'Ben Brown', 'Cy Chan', 'Dee Dhaliwal', 'Eli Evans'].map(n => n.split(' '));
  _cache.students[cid] = names.map(([firstName, lastName], i) => ({ id: 's' + i, firstName, lastName }));
  _cache.assessments[cid] = ASSESSMENTS;
  _cache.scores[cid] = Object.fromEntries(
    Object.entries(MARKS).map(([sid, marks]) => [
      sid,
      marks.map(([assessmentId, tagId, score, mod = 0]) => ({
        assessmentId,
        tagId,
        score,
        mod,
        date: day(10),
        note: '',
      })),
    ]),
  );
  _cache.statuses[cid] = {};
  for (const [sid, byWork] of Object.entries(STATUSES))
    for (const [aid, status] of Object.entries(byWork)) _cache.statuses[cid][sid + ':' + aid] = status;
  _cache.courseConfigs[cid] = {};
}

const said = el => (el ? el.textContent.trim() : '');
const styleOf = el => (el ? el.getAttribute('style') || '' : '');
/* The level a colour stands for: 0 for the grey of nothing scored. */
const levelIn = style => Math.max(0, ...[1, 2, 3, 4].filter(l => style.includes(PROF_COLORS[l])));

afterEach(unmount);

describe.each(['proficiency', 'letter', 'both'])('a %s class', style => {
  const cid = 'c-' + style;
  const open = () => {
    mount(() => seed(cid, style), { course: cid });
    for (const [sid, mark] of Object.entries(DONE)) Grader.setMark(cid, sid, 'done', mark);
    PageGradebook.render();
  };

  it('has the same students and assessments, drafts left out', () => {
    open();
    const cells = [...document.querySelectorAll('.gb-scores-cell')];
    expect(new Set(cells.map(c => c.dataset.sid))).toEqual(new Set(readStudents(cid, 'lastName').map(s => s.id)));
    expect(new Set(cells.map(c => c.dataset.aid))).toEqual(new Set(readAssessments(cid).map(a => a.id)));
    expect(cells).toHaveLength(35);
  });

  it('says the same in every cell', () => {
    open();
    for (const cell of document.querySelectorAll('.gb-scores-cell')) {
      const { sid, aid } = cell.dataset;
      const shown = readCellShown(cid, sid, aid);
      const marks = (shown.late && shown.kind !== 'status' ? 'L' : '') + (shown.separate ? 'S' : '');
      const where = `${sid} on ${aid}`;
      expect((shown.lines.join('') || '—') + (shown.kind === 'none' ? '' : marks), where).toBe(said(cell));
      if (shown.kind === 'level' || shown.kind === 'points')
        expect(styleOf(cell), where).toContain(PROF_COLORS[shown.level]);
      expect(shown.outOfRange, where).toBe(cell.classList.contains('gb-scores-warning'));
      if (shown.word) expect(cell.getAttribute('aria-label'), where).toContain(', ' + shown.word);
    }
  });

  it('says the same Overall for every student and the class', () => {
    open();
    const heads = [...document.querySelectorAll('#gb-rowheads .gb-grid-rowhead-grade')];
    const students = readStudents(cid, 'lastName');
    expect(heads).toHaveLength(students.length + 1); // the last is the class's own
    students.forEach(({ id }, i) => {
      const { grades, word } = readOverall(cid, id);
      const parts = [...heads[i].querySelectorAll('.gb-grade-text')];
      expect(grades.map(g => g.text)).toEqual(parts.map(said));
      expect(grades.map(g => g.level)).toEqual(parts.map(p => levelIn(styleOf(p))));
      expect(word).toBe(said(heads[i].querySelector('.gb-grade-word')));
    });
    const foot = document.querySelector('.gb-class-overall');
    expect(readClassOverall(cid)).toEqual({ text: said(foot), level: levelIn(styleOf(foot)) });
  });

  it('says the same Class Average under every column', () => {
    open();
    const cells = [...document.querySelectorAll('.gb-scores-avg')];
    expect(cells.map(c => c.dataset.aid).sort()).toEqual(
      readAssessments(cid)
        .map(a => a.id)
        .sort(),
    );
    for (const cell of cells) {
      const value = cell.querySelector('.gb-avg-val');
      const aid = cell.dataset.aid;
      const { text, level } = readClassAverage(cid, aid);
      expect(text.replace(' · ', '') || '—', aid).toBe(said(value));
      expect(level, aid).toBe(text ? levelIn(styleOf(value)) : 0);
    }
  });
});

const press = selector => click(document.querySelector(selector));
const rowsNow = () => [...document.querySelectorAll('.gb-scores-row')].map(row => row.dataset.sid);
const columnsNow = () => [...document.querySelectorAll('.gb-scores-row')[0].children].map(cell => cell.dataset.aid);

it.each(['proficiency', 'letter'])('orders the rows as the corner buttons do, and says the same (%s)', style => {
  const cid = 'c-order-' + style;
  mount(() => seed(cid, style), { course: cid });
  const button = key => document.querySelector(`[data-action="toggleSort"][data-sortkey="${key}"]`);
  let order = FIRST_ORDER;
  const same = () => {
    const rows = inOrder(readStudents(cid, 'lastName'), order, ({ id }) => readOverall(cid, id));
    expect(
      rows.map(({ id }) => id),
      order,
    ).toEqual(rowsNow());
    expect(studentButton(order).tip).toBe(button('name').getAttribute('title'));
    expect(studentButton(order).order).toBe(said(button('name').querySelector('.gb-sort-order')));
    expect(overallTip(order)).toBe(button('overall').getAttribute('title'));
  };
  same();
  for (const key of ['name', 'name', 'name', 'name', 'overall', 'overall', 'overall', 'name']) {
    click(button(key));
    order = key === 'name' ? nextNameOrder(order) : nextOverallOrder(order);
    same();
  }
});

it('filters the columns, orders them and names the chips as the toolbar does', () => {
  const cid = 'c-filter';
  const fill = () => {
    seed(cid, 'proficiency');
    _cache.categories[cid] = [
      { id: 'late', name: 'Labs', weight: 40, displayOrder: 2 },
      { id: 'first', name: 'Tests', weight: 60, displayOrder: 1 },
    ];
    _cache.modules[cid] = [{ id: 'm1', name: 'Unit 1', color: '#123456' }];
    _cache.assessments[cid] = ASSESSMENTS.map((a, i) => ({
      ...a,
      categoryId: i % 2 ? 'first' : 'late',
      moduleId: i < 3 ? 'm1' : null,
    }));
  };
  mount(fill, { course: cid });
  const has = {
    categories: readCategories(cid),
    modules: readModules(cid),
    competencies: readCompetencies(cid),
  };
  let newestFirst = true;
  const same = filters => {
    expect(shownAssessments(readAssessments(cid), filters, newestFirst).map(({ id }) => id)).toEqual(columnsNow());
    const drawn = [...document.querySelectorAll('.atb-chip')].map(said);
    expect(chips(filters, has).map(({ text }) => text)).toEqual(drawn);
  };
  same(NO_FILTERS);
  press('[data-action="toggleNewestFirst"]');
  newestFirst = false;
  same(NO_FILTERS);
  press('[data-action="toggleFilterPanel"]');
  let filters = NO_FILTERS;
  for (const [kind, id, control] of [
    ['categories', 'first', '[data-action="toggleCategoryFilter"][data-catid="first"]'],
    ['competencies', 'secT1', '[data-action="toggleSectionFilter"][data-secid="secT1"]'],
    ['modules', 'm1', '[data-action="toggleModuleFilter"][data-moduleid="m1"]'],
  ]) {
    press(control);
    filters = { ...filters, [kind]: [id] };
    same(filters);
  }
});

it('finds the same students as the search box', () => {
  const cid = 'c-search';
  const fill = () => {
    seed(cid, 'proficiency');
    Object.assign(_cache.students[cid][2], { preferred: 'Kit', studentNumber: '100234' });
  };
  mount(fill, { course: cid });
  for (const search of ['kit', 'CY', 'han', '0234', ' ben ', 'a']) {
    const box = document.querySelector('#gb-search, input[type="search"], .atb-search input');
    box.value = search;
    box.dispatchEvent(new document.defaultView.Event('input', { bubbles: true }));
    const rows = shownStudents(readStudents(cid, 'lastName'), search, []);
    expect(
      rows.map(({ id }) => id),
      search,
    ).toEqual(rowsNow());
  }
});

/* Today's Gradebook clears the term each time it draws, so it never shows either. The pages that keep a term do. */
it('shows IE in place of the letter for the report on screen, and the grade again without it', () => {
  const cid = 'c-ie';
  mount(() => seed(cid, 'both'), { course: cid });
  const term = { ordinal: 1, label: 'Term 1', starts_on: '2026-09-08', ends_on: '2026-12-18' };
  _cache.courseConfigs[cid] = { reportingTerms: [term] };
  const usual = readGrade(cid, 's0').text;
  upsertTermRating(cid, 's0', 'term-1', { reportingBasis: 'ie', ieDeadline: day(30) });
  showTerm(cid, 1);
  expect(readOverall(cid, 's0').grades.at(-1).text).toBe('IE');
  expect(readGrade(cid, 's0').text).toMatch(/IE$/);
  showTerm(cid, null);
  expect(readGrade(cid, 's0').text).toBe(usual);
});

/* Demo Mode's Science 8 with its student page on: drafts, photos to grade, writing, pairs and a question waiting. */
describe('a class whose students have a page', () => {
  const cid = 'sci8';
  const wasDemo = window.isDemoMode;
  beforeAll(() => runInThisContext(appScript('shared/seed-data.js'), { filename: 'shared/seed-data.js' }));
  const open = () => {
    mount(
      () => {
        window.isDemoMode = () => true;
        Object.keys(COURSES).forEach(id => _clearCourseLocalState(id));
        CURRICULUM_INDEX = newBankIndex(['SCI8']);
        seedIfNeeded();
        const on = { student_page_enabled: true, return_grades: 'on_return', reflect_on_feedback: true };
        saveCourseConfig(cid, { ...getCourseConfig(cid), ...on });
        const work = JSON.parse(localStorage.getItem('gb-student-work-' + cid));
        localStorage.setItem(
          'gb-student-work-' + cid,
          JSON.stringify({ ...work, course: { ...work.course, send_work: true } }),
        );
      },
      { course: cid },
    );
    // The sample's grades are all returned: a new one is a draft.
    const piece = readAssessments(cid).find(a => a.scoring === 'points');
    Grader.setPoints(cid, readStudents(cid, 'lastName')[0].id, piece.id, 1);
    PageGradebook.render();
  };
  afterEach(() => (window.isDemoMode = wasDemo));

  it('says the same of every cell, aloud and when pointed at', () => {
    open();
    const students = new Map(readStudents(cid, 'lastName').map(s => [s.id, s]));
    const pieces = new Map(readAssessments(cid).map(a => [a.id, a]));
    const seen = { draft: 0, toGrade: 0, photos: 0, asked: 0, cameIn: 0 };
    for (const cell of document.querySelectorAll('.gb-scores-cell')) {
      const { sid, aid } = cell.dataset;
      const waiting = readCellWaiting(cid, sid, aid);
      // Today's cell opens the grader, which isn't in the new app yet.
      const today = (cell.getAttribute('title') ?? '').replace(' Click to open in the grader.', '');
      expect(cellTip(waiting)).toBe(today);
      expect(cellSpoken(students.get(sid), pieces.get(aid), readCellShown(cid, sid, aid), waiting)).toBe(
        cell.getAttribute('aria-label'),
      );
      seen.draft += waiting.draft;
      seen.toGrade += waiting.toGrade;
      seen.photos += Boolean(waiting.cameIn?.photos);
      seen.asked += waiting.asked !== null;
      seen.cameIn += waiting.cameIn !== null;
    }
    expect(Object.entries(seen).filter(([, n]) => !n)).toEqual([]);
  });

  it('counts the same under Show, and leaves the same rows and columns', () => {
    open();
    const students = readStudents(cid, 'lastName');
    const newestFirst = document.querySelector('.gb-newest-first').getAttribute('aria-pressed') === 'true';
    const pieces = shownAssessments(readAssessments(cid), NO_FILTERS, newestFirst);
    const waiting = readWaiting(
      cid,
      students.map(s => s.id),
      pieces.map(a => a.id),
    );
    const options = () => [...document.querySelectorAll('.atb-show [data-show]')];
    let show = 'all';
    const same = () => {
      expect(showChoices(waiting, show).map(({ name, count }) => name + (count ?? ''))).toEqual(
        options().map(el => said(el.querySelector('.atb-lab')) + said(el.querySelector('.atb-badge'))),
      );
      expect(showChoices(waiting, show).map(({ tip }) => tip)).toEqual(options().map(el => el.title));
      const left = onlyWaiting(waiting, show, students, pieces);
      expect(left.students.map(s => s.id)).toEqual(rowsNow());
      expect(left.assessments.map(a => a.id)).toEqual(columnsNow());
    };
    same();
    expect(options().map(el => el.dataset.show)).toEqual(['all', 'tograde', 'toreturn', 'questions']);
    for (const [id, old] of [
      ['toGrade', 'tograde'],
      ['toReturn', 'toreturn'],
      ['questions', 'questions'],
      ['questions', 'questions'],
    ]) {
      press(`[data-show="${old}"]`);
      show = showNow(waiting, nextShow(show, id));
      same();
    }
  });
});

it('writes the same second line under every title', () => {
  const cid = 'c-titles';
  mount(() => seed(cid, 'proficiency'), { course: cid });
  const pieces = new Map(readAssessments(cid).map(a => [a.id, a]));
  const drawn = [...document.querySelectorAll('.gb-scores-assess-meta')].map(said);
  expect(columnsNow().map(id => titleLine(pieces.get(id)))).toEqual(drawn);
});
