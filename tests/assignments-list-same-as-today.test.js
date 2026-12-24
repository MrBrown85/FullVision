/**
 * The new Assignments list (features/assignments/, data-api/classAssignments.ts) against today's page
 * (teacher/assign-dibels.ts, renderAssessmentList): made-up classes drawn by today's code and read through the door, with
 * the same cards in the same order and folders, saying the same things and counting the same. It goes when the old page
 * does. The rule each line is held to, in today's code:
 *   A15       the order: teacher/assign-cards.ts sortAssessmentsForList, over getAssessments (assign-form-tips.ts render)
 *   D4 to D6  the category pill and Needs a Category: assign-dibels.ts renderAssessCard; assign-form-tips.ts _categoryChipTip
 *   D7, D8    scoring and Factor: assign-form-tips.ts _cardScoringBadges; the rubric's chip: assign-dibels.ts
 *   (not yet all of D9)  Core Competencies, and Pair or Group: assign-dibels.ts renderAssessCard
 *   D11, D12  Draft, and Students See It: assign-draft.ts chipHtml
 *   D13       the dates: assign-dibels.ts renderAssessCard writes the year on each (formatDate). The new page leaves
 *             it off in this school year, as the card's own Students See It chip does (formatShortDate): `shortDates`
 *   D14, D16  missing: assign-dibels.ts _cardCounts; to grade: assign-show.ts toGradeChipHtml; to return and returned:
 *             assign-returns.ts _returnChipsHtml
 *   D23, D24  an open card's description, and an open Draft: assign-dibels.ts _cardBodyHtml; assign-draft.ts bodyHtml
 *   D26       a class with none: assign-dibels.ts renderAssessmentList
 *   F1, F7 to F10  the folders: assign-dibels.ts renderAssessmentList; assign-modules.ts toggleModuleFolder
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { keepFolderClosed, readAssignments, readClosedModules } from '../data-api/classAssignments.ts';
import { NOTHING_ASKED, pressCard, pressFolder } from '../features/assignments/model/asked.ts';
import { readWorkList } from '../features/assignments/model/list.ts';
import { U, seedClass, clearClass, click, openAssignments, closePages } from './helpers/pin-save-paths.js';

let classes = 200;
let CID; // each test's own, so nothing is kept from the one before
const IDS = Array.from({ length: 8 }, (_, i) => U(100 + i));
const [Q, PLAN] = [U(41), U(42)];
const [UNIT1, UNIT2, UNIT3] = [U(61), U(62), U(63)];
const [ESSAYS, PRACTICE] = [U(81), U(82)];
const RUBRIC = U(71);
const WORK = Object.fromEntries(
  ['ESSAY', 'QUIZ', 'LAB', 'EXIT', 'TALK', 'BENCH', 'PLAN', 'FAIR', 'OLD', 'LOST', 'DRILL', 'POSTER', 'SOON'].map(
    (name, i) => [name, U(31 + i)],
  ),
);
let wasDemo;

const piece = (name, title, more) => ({ id: WORK[name], title, tagIds: [Q], date: '2026-10-10', ...more });

/** A class with every kind of card: modules, categories, a rubric, work sent in, and grades held until returned. */
const FULL = [
  piece('ESSAY', 'Essay', { tagIds: [Q, PLAN], categoryId: ESSAYS, moduleId: UNIT1, display_order: 2, weight: 2 }),
  piece('QUIZ', 'Quiz', { scoreMode: 'points', maxPoints: 20, categoryId: PRACTICE, display_order: 1 }),
  piece('LAB', 'Lab', {
    rubricId: RUBRIC,
    categoryId: ESSAYS,
    moduleId: UNIT1,
    display_order: 3,
    dueDate: '2026-10-17',
  }),
  piece('EXIT', 'Exit Ticket', { scoreMode: 'complete', maxPoints: 1, categoryId: ESSAYS, moduleId: UNIT2 }),
  piece('TALK', 'Talk', {
    categoryId: ESSAYS,
    moduleId: UNIT1,
    display_order: 4,
    collaboration: 'group',
    groups: [IDS.slice(0, 3)],
    coreCompetencyIds: ['COM', 'CT', 'nothing'],
    weight: 0.5,
  }),
  piece('BENCH', 'Reading Benchmark', {
    scoreMode: 'dibels',
    tagIds: [],
    date: '2026-10-12',
    display_order: 5,
    weight: 2,
  }),
  piece('PLAN', 'Plan', { isDraft: true, categoryId: ESSAYS, date: '2026-11-20', description: 'Not shown.' }),
  piece('FAIR', 'Science Fair', { categoryId: ESSAYS, date: '2026-11-21', dateAssigned: '2026-11-20' }),
  piece('OLD', 'Old Draft', { isDraft: true, categoryId: ESSAYS, date: '2026-10-01', moduleId: UNIT1 }),
  piece('LOST', 'Lost', { moduleId: U(69), date: '2026-10-14', description: 'Two pages.\nDouble spaced.' }),
  piece('DRILL', 'Drill', { categoryId: U(89), date: '2026-10-14', collaboration: 'pair' }),
  piece('POSTER', 'Poster', { scoreMode: 'points', maxPoints: 0, categoryId: ESSAYS, date: '2026-10-16' }), // assigned today
  piece('SOON', 'Next Year', { categoryId: ESSAYS, date: '2027-09-08', dueDate: '2027-09-15' }),
];

function sent(sid, aid) {
  const at = '2026-10-16T16:00:00Z';
  const file = {
    id: 'f' + sid.slice(-3) + aid.slice(-2),
    page: 1,
    path: 'p.jpg',
    thumb_path: 't.jpg',
    sha256: sid + aid,
  };
  return {
    id: 'w' + sid.slice(-3) + aid.slice(-2),
    assessment_id: aid,
    enrollment_id: sid,
    version: 1,
    state: 'sent',
    sent_by: 'student',
    on_paper: false,
    note: null,
    sent_at: at,
    created_at: at,
    files: [file],
  };
}

function seedFull({ prefs = {}, onlyFiled = false } = {}) {
  seedClass(CID, {
    students: IDS.map((id, i) => ({ id, firstName: 'S' + i, lastName: 'L' + i })),
    learningMaps: {
      subjects: [],
      sections: [
        { id: U(51), name: 'Question', tags: [{ id: Q, label: 'Question', text: 'Ask questions' }] },
        { id: U(52), name: 'Plan', tags: [{ id: PLAN, label: 'Plan', text: 'Plan a test' }] },
      ],
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    },
    categories: [
      { id: ESSAYS, name: 'Essays', weight: 30, displayOrder: 1 },
      { id: PRACTICE, name: 'Practice', weight: 0, displayOrder: 0 },
    ],
    rubrics: [{ id: RUBRIC, name: 'Lab Skills', criteria: [{ id: U(72), name: 'Safety', tagIds: [Q], levels: {} }] }],
    modules: [
      { id: UNIT1, name: 'Unit 1', color: '#6366f1' },
      { id: UNIT2, name: 'Unit 2', color: '#0891b2' },
      { id: UNIT3, name: 'Unit 3', color: '#10b981' },
    ],
    assessments: FULL.filter(({ moduleId }) => !onlyFiled || [UNIT1, UNIT2].includes(moduleId)),
    statuses: {
      [IDS[6] + ':' + WORK.ESSAY]: 'NS',
      [IDS[7] + ':' + WORK.ESSAY]: 'NS',
      [IDS[7] + ':' + WORK.QUIZ]: 'NS',
      [IDS[5] + ':' + WORK.QUIZ]: 'EXC',
      [IDS[6] + ':' + WORK.BENCH]: 'NS',
    },
    courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
  });
  saveDashboardPrefs({ closedModules: prefs });
  saveDemoStudentWork(CID, {
    course: { send_work: true },
    assessments: [
      { id: WORK.LAB, students_send: 'photos' },
      { id: WORK.TALK, students_send: 'photos', group_work: 'group' },
      { id: WORK.EXIT, students_send: 'nothing' }, // as a quiz is
    ],
    submissions: [...IDS.slice(0, 5).map(sid => sent(sid, WORK.LAB)), sent(IDS[0], WORK.TALK), sent(IDS[5], WORK.TALK)],
  });
  Grader.setLevel(CID, IDS[3], WORK.LAB, U(72), 3, 0);
  Grader.setLevel(CID, IDS[4], WORK.LAB, U(72), 2, 0);
  Grader.returnGrades(CID, WORK.LAB, [IDS[4]]);
  Grader.setLevel(CID, IDS[0], WORK.ESSAY, Q, 3, 0);
  Grader.setLevel(CID, IDS[1], WORK.ESSAY, Q, 4, 0);
  Grader.setLevel(CID, IDS[1], WORK.BENCH, 'overall', 3, 0);
}

/** A class with nothing set up: no modules, no categories, and students with no page. */
function seedPlain() {
  seedClass(CID, {
    students: IDS.slice(0, 3).map((id, i) => ({ id, firstName: 'S' + i, lastName: 'L' + i })),
    assessments: [
      piece('ESSAY', 'Essay', { date: '2026-10-10', dueDate: '2026-10-12' }),
      piece('QUIZ', 'Quiz', { date: '2026-10-12', scoreMode: 'points', maxPoints: 12.5, weight: 3 }),
      piece('FAIR', 'Science Fair', { date: '2026-11-20', categoryId: ESSAYS }),
      piece('LAB', 'Lab', { date: '2026-10-12' }),
      piece('PLAN', 'Plan', { date: '', isDraft: true }),
    ],
    statuses: { [IDS[0] + ':' + WORK.ESSAY]: 'NS' },
  });
  COURSES[CID].gradingSystem = 'letter';
  Grader.setLevel(CID, IDS[1], WORK.ESSAY, Q, 3, 0);
}

const text = el => (el ? el.textContent.trim() : '');
const styleOf = (el, name) =>
  new RegExp('(?:^|;)\\s*' + name + ':([^;]*)').exec(el.getAttribute('style') || '')?.[1] ?? '';

/** A chip of today's card as [its words, its tip's first line, its tip, its own colours]. */
function todayChip(el) {
  const name = text(el);
  const tip = el.getAttribute('data-chip-tip') ?? el.getAttribute('title') ?? '';
  const colours = [styleOf(el, 'background'), styleOf(el, 'color'), styleOf(el, 'border-color')];
  return [name, el.getAttribute('data-chip-tip-name') ?? name, tip, ...colours];
}

/** Today's "Oct 10, 2026 → Sep 15, 2027" as the new page writes the same days: "Oct 10 → Sep 15, 2027". */
function shortDates(long) {
  const two = n => String(n).padStart(2, '0');
  const dayOf = at => at.getFullYear() + '-' + two(at.getMonth() + 1) + '-' + two(at.getDate());
  const days = long ? long.split(' → ').map(each => dayOf(new Date(each))) : [];
  return days.map(day => formatShortDate(day, courseToday(CID))).join(' → ');
}

function todayCard(card) {
  // A hidden span keeps the place of a quiz's own line, which this list leaves to today's page.
  const marks = Array.from(card.querySelector('.assess-meta').children).filter(el => !el.hasAttribute('hidden'));
  const date = marks.findIndex(el => el.classList.contains('assess-date'));
  const counts = marks
    .slice(date + 1)
    .flatMap(el => (el.classList.contains('assess-returns') ? [...el.children] : [el]));
  const body = card.querySelector('.draft-body p') ?? card.querySelector('.assess-body > div[style*="pre-line"]');
  return {
    id: card.id.slice(3),
    title: text(card.querySelector('.assess-title')),
    isDraft: card.classList.contains('is-draft'),
    isOpen: card.classList.contains('open'),
    chips: marks.slice(0, date).map(todayChip),
    dates: shortDates(text(marks[date])),
    counts: counts.map(el => [text(el), el.getAttribute('title') ?? '']),
    body: body ? body.textContent : '',
  };
}

/** The page as today's code draws it: what it says with none, its folders, and the cards outside any. */
function today() {
  const main = document.getElementById('main');
  const cardsIn = el => Array.from(el.querySelectorAll('.assess-card')).map(todayCard);
  const folders = Array.from(main.querySelectorAll('.mod-folder')).map(folder => ({
    key: folder.dataset.moduleId,
    name:
      folder.querySelector('.mod-folder-name-input')?.getAttribute('value') ??
      text(folder.querySelector('.mod-folder-name')),
    colour: styleOf(folder, '--mod-color'),
    count: text(folder.querySelector('.mod-folder-meta')),
    isOpen: folder.classList.contains('open'),
    cards: cardsIn(folder),
  }));
  const inFolders = new Set(folders.flatMap(({ cards }) => cards.map(({ id }) => id)));
  return {
    empty: [text(main.querySelector('.empty-state-title')), text(main.querySelector('.empty-state-text'))],
    folders,
    loose: cardsIn(main).filter(({ id }) => !inFolders.has(id)),
  };
}

const colours = ({ fill, words, edge }) => [fill, words, edge];
// Left out: the card's own key, and what its chips mean, which today's page says only in their tips (the owner, Dec 23).
const newCard = ({ id, title, isDraft, isOpen, dates, body, ...card }) => ({
  ...{ id, title, isDraft, isOpen, dates, body },
  chips: card.chips.map(each => [each.name, each.about, each.tip, ...colours(each)]),
  counts: card.counts.map(({ name, tip }) => [name.toLowerCase(), tip]), // "3 To Grade": the owner's change
});

/** The same page through the door and the new page's rules. */
function rebuilt(asked = NOTHING_ASKED) {
  const list = readWorkList(CID, asked);
  return {
    list,
    asked,
    shown: {
      empty: list.empty ? [list.empty.title.toLowerCase(), list.empty.hint] : ['', ''],
      // An empty folder's sentence is in the last test.
      folders: list.folders.map(({ hint: _, ...folder }) => ({ ...folder, cards: folder.cards.map(newCard) })),
      loose: list.loose.map(newCard),
    },
  };
}

/** Today's title is "No assessments yet"; the new one is in Title Case (CLAUDE.md rule 9). */
const todayShown = () => {
  const page = today();
  return { ...page, empty: [page.empty[0].toLowerCase(), page.empty[1]] };
};
/** What the door and the new page's rules say, and then what today's page says: the door is read before that page is
 * drawn, so it leans on nothing the page does. */
function both(seed, params) {
  seed();
  const { shown } = rebuilt(params ? pressCard(NOTHING_ASKED, params.open) : NOTHING_ASKED);
  openAssignments(seed, CID, params); // which empties the page's storage first
  return { shown, old: todayShown() };
}
const everyCard = page => [...page.folders.flatMap(({ cards }) => cards), ...page.loose];
const saidOn = page => everyCard(page).flatMap(({ chips, counts }) => [...chips, ...counts].map(([name]) => name));
const header = id => document.querySelector('#ac-' + id + ' .assess-header');

beforeEach(() => {
  CID = U((classes += 1));
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
  localStorage.clear();
  saveDashboardPrefs({ closedModules: {} });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-16T19:00:00Z')); // noon on Oct 16 in BC
});
afterEach(() => {
  closePages();
  clearClass(CID);
  localStorage.clear();
  window.isDemoMode = wasDemo;
  vi.useRealTimers();
});

it('lists a full class as today’s page does: order, folders, chips, dates and counts (A15, D3-D8, D11-D14, D16, F1, F7, F8)', () => {
  const { shown, old } = both(seedFull);
  expect(shown).toEqual(old);
  // The made-up class holds what the lines are about, so an empty page can't pass.
  const said = everyCard(old).flatMap(({ chips, counts }) => [...chips, ...counts].map(([name]) => name));
  expect(said).toEqual(
    expect.arrayContaining(['Essays', 'Practice', 'Needs a Category', 'No Category', 'Lab Skills', 'Competencies']),
  );
  expect(said).toEqual(
    expect.arrayContaining(['20 Points', '100 Points', 'Complete/Incomplete', 'DIBELS', 'Factor 2×']),
  );
  expect(said).toEqual(expect.arrayContaining(['Factor 0.5×', 'COM', 'CT', 'Group', 'Pair', 'Draft']));
  expect(said).toEqual(expect.arrayContaining(['Students See It Nov 20', 'Students See It Sep 8, 2027']));
  expect(said).toEqual(expect.arrayContaining(['2 missing', '1 missing', '3 to grade', '2 to grade', '2 to return']));
  expect(said).toEqual(expect.arrayContaining(['1 to return', '1 returned']));
  const dates = everyCard(rebuilt().shown).map(({ dates }) => dates);
  expect(dates).toEqual(expect.arrayContaining(['Oct 10 → Oct 17', 'Oct 10', 'Sep 8, 2027 → Sep 15, 2027', 'Nov 20']));
  expect(document.querySelector('#ac-' + WORK.LAB + ' .assess-date').textContent).toBe('Oct 10, 2026 → Oct 17, 2026');
  expect(old.folders.map(({ name, count }) => name + ': ' + count)).toEqual([
    'Unit 1: 4 Assignments',
    'Unit 2: 1 Assignment',
    'Unit 3: 0 Assignments',
    'Ungrouped Assignments: 8 Assignments',
  ]);
  // Never placed sits on top, the newest first; then the teacher's own places.
  expect(old.folders.at(-1).cards.map(({ title }) => title)).toEqual([
    'Next Year',
    'Science Fair',
    'Plan',
    'Poster',
    'Lost',
    'Drill',
    'Quiz',
    'Reading Benchmark',
  ]);
});

it('lists a class with no modules, categories or student page as today’s page does (A15, D7, D8, D12-D14, F7)', () => {
  const { shown, old } = both(seedPlain);
  expect(shown).toEqual(old);
  expect(old.folders).toEqual([]);
  expect(old.loose.map(({ title }) => title)).toEqual(['Science Fair', 'Quiz', 'Lab', 'Essay', 'Plan']);
  const said = old.loose.flatMap(({ chips, counts }) => [...chips, ...counts].map(([name]) => name));
  expect(said).toEqual(
    expect.arrayContaining(['No Category', 'Unknown Category', '12.5 Points', 'Factor 3×', '1 missing']),
  );
  expect(said.join()).not.toMatch(/Students See It|to return|returned|to grade/);
});

it('leaves a quiz’s waiting answers to today’s page, which has a line of its own for them (D14)', () => {
  const { GraderQuiz } = window;
  window.GraderQuiz = { ...GraderQuiz, work: (_, id) => (id === WORK.EXIT ? { waiting: { [IDS[0]]: true } } : null) };
  try {
    const { shown, old } = both(seedFull);
    expect(GraderWork.workCounts(CID, WORK.EXIT, IDS).tograde).toBe(1);
    expect(shown).toEqual(old);
  } finally {
    window.GraderQuiz = GraderQuiz;
  }
});

it('counts nothing to return or returned once grades are not held, and nothing to grade once students have no page (D12, D14, D16)', () => {
  openAssignments(seedFull, CID);
  expect(readAssignments(CID).some(({ counts }) => counts.toReturn > 0)).toBe(true);
  // Saved straight to the class, so the rows still wait as a device holds them before the server answers.
  saveCourseConfig(CID, { student_page_enabled: true, return_grades: 'on_save' });
  window.PageAssignments.render();
  let old = todayShown();
  expect(rebuilt().shown).toEqual(old);
  expect(saidOn(old).join()).not.toMatch(/to return|returned/);
  expect(saidOn(old)).toEqual(expect.arrayContaining(['3 to grade', 'Students See It Nov 20']));
  saveCourseConfig(CID, {});
  window.PageAssignments.render();
  old = todayShown();
  expect(rebuilt().shown).toEqual(old);
  expect(saidOn(old).join()).not.toMatch(/Students See It|to return|returned|to grade/);
  expect(saidOn(old)).toContain('2 missing');
});

it('shows Ungrouped Assignments as a closed heading when every piece is in a module (F8)', () => {
  const { shown, old } = both(() => seedFull({ onlyFiled: true }));
  expect(shown).toEqual(old);
  expect(old.folders.map(({ key, isOpen, cards }) => [key, isOpen, cards.length])).toContainEqual([
    '__none__',
    false,
    0,
  ]);
});

it('opens each card on the same words as today’s page: its description, or what a Draft is (D1, D23, D24)', () => {
  openAssignments(seedFull, CID);
  let { asked } = rebuilt();
  for (const { id } of everyCard(today())) {
    click(header(id));
    asked = pressCard(asked, id);
  }
  // Today's click draws a Draft's card in place as assigned work: its Draft look goes and its grading grid shows
  // (teacher/assign-card-open.ts, _redrawCards). The whole page drawn again is what D24 says, and what is held here.
  window.PageAssignments.render();
  const old = todayShown();
  expect(rebuilt(asked).shown).toEqual(old);
  const bodies = everyCard(old).map(({ body }) => body);
  expect(bodies).toContain('Two pages.\nDouble spaced.');
  expect(bodies).toContain(
    'Students can’t see this yet, and it isn’t in the gradebook. Once assigned, students see it from Nov 20.',
  );
  expect(bodies).toContain('Students can’t see this yet, and it isn’t in the gradebook.');
  expect(everyCard(old).every(({ isOpen }) => isOpen)).toBe(true);
});

it('keeps the folders the teacher left closed, and a press saves and shows what today’s page does (F9)', () => {
  const { shown, old } = both(() => seedFull({ prefs: { [CID]: [UNIT2, '__none__'] } }));
  expect(shown).toEqual(old);
  expect(today().folders.map(({ isOpen }) => isOpen)).toEqual([true, false, true, false]);
  const kept = () => [...readClosedModules(CID)].sort();

  // Unit 1 closes with a card open in it, and that card closes too. Then Unit 2 opens, and Ungrouped closes.
  click(header(WORK.LAB));
  click(header(WORK.QUIZ));
  let now = rebuilt(pressCard(pressCard(NOTHING_ASKED, WORK.LAB), WORK.QUIZ));
  expect(now.shown).toEqual(todayShown());
  for (const [at, unit] of [UNIT1, UNIT2, '__none__'].entries()) {
    // The new page's press first: what it keeps, and what it then shows.
    const before = getDashboardPrefs().closedModules;
    const folder = now.list.folders.find(({ key }) => key === unit);
    keepFolderClosed(CID, unit, folder.isOpen);
    now = rebuilt(pressFolder(now.asked, folder));
    const keptByNew = kept();
    // Put back as it was, today's page takes the same press.
    saveDashboardPrefs({ closedModules: before });
    click(document.querySelector('.mod-folder[data-module-id="' + unit + '"] .mod-folder-header'));
    window.PageAssignments.render();
    expect(keptByNew).toEqual(kept());
    expect(now.shown).toEqual(todayShown());
    // Ungrouped was kept closed and showed open only for its open card: the press closes it, and it stays kept.
    expect(kept()).toEqual(
      [
        [UNIT1, UNIT2, '__none__'],
        [UNIT1, '__none__'],
        [UNIT1, '__none__'],
      ][at].sort(),
    );
    expect(today().folders.map(({ isOpen }) => isOpen)).toEqual(
      [
        [false, false, true, true],
        [false, true, true, true],
        [false, true, true, false],
      ][at],
    );
  }
});

it('opens with the folders an older FullVision kept closed on this device, until one is kept with the settings (F9)', () => {
  const { shown, old } = both(() => {
    seedFull();
    saveDashboardPrefs({ closedModules: {} });
    localStorage.setItem('gb-assign-modules-closed-' + CID, JSON.stringify({ [UNIT2]: true, [UNIT3]: false }));
  });
  expect(shown).toEqual(old);
  expect(old.folders.map(({ isOpen }) => isOpen)).toEqual([true, false, true, true]);
});

it('counts work with only an Overall Comment as graded, as today’s page does (D14)', () => {
  const lab = page =>
    everyCard(page)
      .find(({ title }) => title === 'Lab')
      .counts.map(([name]) => name);
  const { shown, old } = both(() => {
    seedFull();
    Grader.setOverallComment(CID, IDS[0], WORK.LAB, 'Label the axes.');
  });
  expect(shown).toEqual(old);
  expect(lab(old)).toContain('2 to grade'); // 3 without the comment
});

it('shows a closed folder open while a card in it is open, as today’s page does (F10)', () => {
  const { shown, old } = both(() => seedFull({ prefs: { [CID]: [UNIT1] } }), { open: WORK.LAB });
  expect(shown).toEqual(old);
  expect(old.folders[0]).toMatchObject({ name: 'Unit 1', isOpen: true });
});

it('says a class with none has none, in today’s words (D26)', () => {
  const { shown, old } = both(() => seedClass(CID, { students: [{ id: IDS[0], firstName: 'S', lastName: 'L' }] }));
  expect(shown).toEqual(old);
  expect(old.empty).toEqual(['no assessments yet', 'Create your first assessment to start grading.']);
});

it('says so above the modules of a class that has modules and no work (D26, F1, F8)', () => {
  const modules = [{ id: UNIT1, name: 'Unit 1', color: '#6366f1' }];
  const { shown, old } = both(() =>
    seedClass(CID, { students: [{ id: IDS[0], firstName: 'S', lastName: 'L' }], modules }),
  );
  expect(shown).toEqual(old);
  expect(old.empty[0]).toBe('no assessments yet');
  expect(old.folders.map(({ name, count, isOpen }) => [name, count, isOpen])).toEqual([
    ['Unit 1', '0 Assignments', true],
    ['Ungrouped Assignments', '0 Assignments', false],
  ]);
  expect(text(document.querySelector('.mod-folder.open .mod-folder-empty'))).toBe(
    'Drop assignments here or create a new one',
  );
  expect(rebuilt().list.folders.map(({ hint }) => hint)).toEqual([
    'Drop assignments here or create a new one',
    'Drop an assignment here to take it out of its module', // said once it is pressed
  ]);
});
