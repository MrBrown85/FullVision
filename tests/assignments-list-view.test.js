/**
 * The Assignments page's List view (teacher/assign-list.js; Colin, Nov 16:
 * "Bulk edit assignments, like schoology. Assignments listed, can filter,
 * change order, but along the row there are options to change the
 * settings"). Mockup approved Nov 16.
 *
 * Signed in, every change goes out the way the form's Save Changes sends
 * it: one update_assessment per piece that changed, with only the fields
 * that changed. Students Send is kept with the class's student work
 * (saveAssessmentStudentWork). Sorting changes nothing until Keep This
 * Order; a move by the handle numbers the class 1..n.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  U,
  signIn,
  seedClass,
  clearClass,
  click,
  fire,
  key,
  tick,
  settle,
  confirmOk,
  openAssignments,
  closePages,
} from './helpers/pin-save-paths.js';

const CID = U(1);
const LABS = U(21);
const QUIZZES = U(22);
const PRACTICE = U(23); // 0%: counts toward nothing
const CELLS = U(61);
const CHEM = U(62);
const LAB = U(31);
const QUIZ = U(32);
const TEST = U(33);
const HUNT = U(34);
const Q = U(41);
let wasDemo;
let session = null;

const ASSESSMENTS = [
  { id: LAB, title: 'Cell Lab', tagIds: [Q], date: '2026-09-10', categoryId: LABS, moduleId: CELLS, display_order: 1 },
  {
    id: QUIZ,
    title: 'Cell Quiz',
    tagIds: [Q],
    date: '2026-09-20',
    dueDate: '2026-09-22',
    categoryId: QUIZZES,
    moduleId: CELLS,
    scoreMode: 'points',
    maxPoints: 10,
    display_order: 2,
  },
  {
    id: TEST,
    title: 'Atoms Test',
    tagIds: [Q],
    date: '2026-10-05',
    dueDate: '2026-10-05',
    categoryId: QUIZZES,
    moduleId: CHEM,
    scoreMode: 'points',
    maxPoints: 50,
    weight: 2,
    display_order: 3,
  },
  {
    id: HUNT,
    title: 'Element Hunt',
    tagIds: [Q],
    date: '2026-10-12',
    categoryId: PRACTICE,
    scoreMode: 'complete',
    maxPoints: 1,
    display_order: 4,
  },
];

function seed() {
  seedClass(CID, {
    students: [{ id: U(11), firstName: 'Ava', lastName: 'Adams' }],
    learningMaps: {
      subjects: [],
      sections: [{ id: U(51), name: 'Question', tags: [{ id: Q, label: 'Question', text: 'Ask questions' }] }],
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    },
    categories: [
      { id: LABS, name: 'Labs', weight: 50, displayOrder: 0 },
      { id: QUIZZES, name: 'Quizzes', weight: 50, displayOrder: 1 },
      { id: PRACTICE, name: 'Practice', weight: 0, displayOrder: 2 },
    ],
    modules: [
      { id: CELLS, name: 'Cells', sortOrder: 0 },
      { id: CHEM, name: 'Chemistry', sortOrder: 1 },
    ],
    courseConfigs: {
      reportingTerms: [
        { ordinal: 1, label: 'Term 1', starts_on: '2026-09-01', ends_on: '2026-09-30' },
        { ordinal: 2, label: 'Term 2', starts_on: '2026-10-01', ends_on: '2027-01-31' },
      ],
    },
    assessments: structuredClone(ASSESSMENTS),
  });
  // The server holds these rows, as a load says, so a save sends only what changed.
  _rememberServerState('assessments', CID, structuredClone(ASSESSMENTS));
}

function openList() {
  AssignList.setView(true);
  openAssignments(seed, CID, {});
}

const main = () => document.getElementById('main');
const rowIds = () => Array.from(main().querySelectorAll('tr[data-alv-row]')).map(tr => tr.dataset.alvRow);
const ctl = (aid, k) => main().querySelector('[data-alv-f="' + aid + ':' + k + '"]');
const piece = aid => getAssessments(CID).find(a => a.id === aid);
const updates = () =>
  session
    .since()
    .filter(([name]) => name === 'update_assessment')
    .map(([, p]) => [p.p_id, p.p_patch]);

/* Choose an option the way a person does: the select's value, then change. */
function choose(select, value) {
  Array.from(select.querySelectorAll('option')).forEach(o => {
    if (o.getAttribute('value') === value) o.setAttribute('selected', '');
    else o.removeAttribute('selected');
  });
  fire(select, 'change');
}
function enter(input, value) {
  input.value = value;
  fire(input, 'change');
}

beforeEach(() => {
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => false;
  localStorage.clear();
  session = signIn();
});
afterEach(() => {
  closePages();
  clearClass(CID);
  session.signOut();
  session = null;
  AssignList.setView(false);
  localStorage.clear();
  window.isDemoMode = wasDemo;
});

describe('Assess | Bulk Edit', () => {
  const moreItems = () =>
    Array.from(document.querySelectorAll('.atb-more-wrap .assess-menu-item')).map(b => b.textContent.trim());

  it('Bulk Edit draws one row per assessment in the class order, with no Expand or Collapse; Assess goes back', () => {
    AssignList.setView(false);
    openAssignments(seed, CID, {});
    // Bulk Edit is the switch's third view, not an item of the ⋯ menu.
    expect(moreItems()).not.toContain('Bulk Edit');
    expect(document.querySelector('.atb-more-wrap [data-alv-view], .atb-more-wrap [data-aview]')).toBeNull();
    expect(document.querySelector('.assess-view-seg, .assess-seg-control')).toBeNull();
    click(document.querySelector('.assess-toolbar [data-aview="bulk"]'));
    expect(AssignList.on()).toBe(true);
    expect(rowIds()).toEqual([LAB, QUIZ, TEST, HUNT]);
    // In Bulk Edit the ⋯ menu holds Rubrics alone; there is no Done Editing.
    expect(moreItems()).toEqual(['Rubrics']);
    expect(document.querySelector('.assess-toolbar [data-alv-view]')).toBeNull();
    expect(document.querySelector('.assess-toolbar [data-aview="bulk"]').getAttribute('aria-selected')).toBe('true');
    expect(main().querySelector('.assess-card')).toBeNull();
    // Scoring is shown, not changed.
    expect(ctl(QUIZ, 'title').closest('tr').querySelector('.alv-scoring').textContent).toBe('10 Points');
    click(document.querySelector('.assess-toolbar [data-aview="assess"]'));
    expect(main().querySelector('.assess-card')).not.toBeNull();
    expect(document.querySelector('.assess-toolbar [data-aview="assess"]').getAttribute('aria-selected')).toBe('true');
  });

  it('Open puts the assessment form above the List', () => {
    openList();
    click(ctl(QUIZ, 'open'));
    const form = document.getElementById('new-assess-form');
    expect(form.style.display).toBe('block');
    expect(form.querySelector('#af-title').value).toBe('Cell Quiz');
  });
});

describe('a change along a row', () => {
  it('saves only that field, as the form does', async () => {
    openList();
    await settle();
    session.since();
    enter(ctl(LAB, 'due'), '2026-09-14');
    await settle();
    expect(updates()).toEqual([[LAB, { due_date: '2026-09-14' }]]);
    choose(ctl(LAB, 'category'), QUIZZES);
    await settle();
    expect(updates()).toEqual([[LAB, { category_id: QUIZZES }]]);
    choose(ctl(QUIZ, 'module'), '');
    await settle();
    expect(updates()).toEqual([[QUIZ, { module_id: null }]]);
    enter(ctl(TEST, 'title'), '  Atoms Unit Test ');
    await settle();
    expect(updates()).toEqual([[TEST, { title: 'Atoms Unit Test' }]]);
    enter(ctl(TEST, 'date'), '2026-10-06');
    await settle();
    expect(updates()).toEqual([[TEST, { date_assigned: '2026-10-06' }]]);
    // Taking a due date off.
    enter(ctl(QUIZ, 'due'), '');
    await settle();
    expect(updates()).toEqual([[QUIZ, { due_date: null }]]);
    expect(piece(QUIZ).dueDate).toBeUndefined();
  });

  it('a blank Title or Date Assigned is not saved', async () => {
    openList();
    await settle();
    session.since();
    enter(ctl(LAB, 'title'), '   ');
    enter(ctl(LAB, 'date'), '');
    await settle();
    expect(updates()).toEqual([]);
    expect(ctl(LAB, 'title').value).toBe('Cell Lab');
  });

  it('the Factor steps by 0.5, takes a typed one, and its share shows the change', async () => {
    openList();
    await settle();
    session.since();
    const before = AssignList.shareText(CID, piece(QUIZ));
    click(ctl(QUIZ, 'up'));
    confirmOk();
    await settle();
    expect(updates()).toEqual([[QUIZ, { weight: '1.5' }]]);
    expect(ctl(QUIZ, 'factor').value).toBe('1.5');
    enter(ctl(QUIZ, 'factor'), '1');
    confirmOk();
    await settle();
    expect(updates()).toEqual([[QUIZ, { weight: '1' }]]);
    expect(piece(QUIZ).weight).toBeUndefined();
    enter(ctl(QUIZ, 'factor'), 'abc');
    await settle();
    expect(updates()).toEqual([]);
    expect(before).toBe(AssignList.shareText(CID, piece(QUIZ)));
    // Where the class shows a course %: the share, as the form's bar says it
    // (the category is in the row, so it is not named again).
    COURSES[CID].gradingSystem = 'letter';
    COURSES[CID].gradeLevel = '11';
    expect(AssignList.shareText(CID, piece(HUNT))).toBe('Its category counts 0%');
    expect(AssignList.shareText(CID, piece(QUIZ))).toBe('\u2248 9% of its category');
    expect(AssignList.shareText(CID, { ...piece(QUIZ), weight: 10 })).toBe('50% of its category');
  });
});

describe('the ticked rows', () => {
  it('Shift-click ticks a run; Set Category changes them all, and Undo puts each back', async () => {
    openList();
    await settle();
    session.since();
    tick(ctl(LAB, 'tick'), true);
    const box = ctl(TEST, 'tick');
    box.checked = true;
    box.setAttribute('checked', '');
    const e = new document.defaultView.Event('click', { bubbles: true, cancelable: true });
    e.shiftKey = true;
    box.dispatchEvent(e);
    expect(main().querySelector('.alv-bar-n').textContent).toBe('3 Selected');
    choose(main().querySelector('[data-alv-bulk="category"]'), PRACTICE);
    confirmOk();
    await settle();
    expect(updates()).toEqual([
      [LAB, { category_id: PRACTICE }],
      [QUIZ, { category_id: PRACTICE }],
      [TEST, { category_id: PRACTICE }],
    ]);
    expect(main().querySelector('.alv-bar-done').textContent).toBe('Set Category for 3 assessments.');
    click(main().querySelector('[data-alv-act="undo"]'));
    await settle();
    expect(updates()).toEqual([
      [LAB, { category_id: LABS }],
      [QUIZ, { category_id: QUIZZES }],
      [TEST, { category_id: QUIZZES }],
    ]);
  });

  it('Set Due Date, Set Module and Set Factor reach only the ticked rows', async () => {
    openList();
    await settle();
    session.since();
    tick(ctl(LAB, 'tick'), true);
    tick(ctl(HUNT, 'tick'), true);
    // Dates… → Set Due Date: a date field in the bar, saved on Enter.
    click(main().querySelector('[data-alv-bulk-date="due"]'));
    enter(main().querySelector('[data-alv-bulk-day="due"]'), '2026-12-01');
    key(main().querySelector('[data-alv-bulk-day="due"]'), 'Enter');
    await settle();
    expect(updates()).toEqual([
      [LAB, { due_date: '2026-12-01' }],
      [HUNT, { due_date: '2026-12-01' }],
    ]);
    choose(main().querySelector('[data-alv-bulk="module"]'), '-');
    choose(main().querySelector('[data-alv-bulk="factor"]'), '2');
    confirmOk();
    await settle();
    // Two changes before either is sent go out together.
    expect(updates()).toEqual([
      [LAB, { weight: '2', module_id: null }],
      [HUNT, { weight: '2' }],
    ]);
  });
});

describe('a change that moves grades asks first, and can be undone', () => {
  const question = () => {
    const card = document.querySelector('.confirm-card');
    return card
      ? [card.querySelector('.confirm-title').textContent, card.querySelector('.confirm-message').textContent]
      : null;
  };
  const cancel = () => document.getElementById('confirm-cancel-btn').onclick();

  it('a Factor asks; Cancel sends nothing and the row keeps what was saved', async () => {
    openList();
    await settle();
    session.since();
    click(ctl(QUIZ, 'up'));
    expect(question()).toEqual([
      'Change the Factor?',
      '“Cell Quiz” will count 1.5× as much as work at Factor 1×. This changes students’ grades. You can undo it.',
    ]);
    expect(ctl(QUIZ, 'factor').value).toBe('1');
    cancel();
    await settle();
    expect(question()).toBeNull();
    expect(updates()).toEqual([]);
    expect(piece(QUIZ).weight).toBeUndefined();
  });

  it('OK saves it, and Undo puts it back without asking', async () => {
    openList();
    await settle();
    session.since();
    enter(ctl(TEST, 'factor'), '3');
    confirmOk();
    await settle();
    expect(updates()).toEqual([[TEST, { weight: '3' }]]);
    expect(main().querySelector('.alv-undo-bar').textContent).toContain('Changed the Factor of “Atoms Test”.');
    click(main().querySelector('[data-alv-act="undo"]'));
    expect(question()).toBeNull();
    await settle();
    expect(updates()).toEqual([[TEST, { weight: '2' }]]);
    expect(main().querySelector('.alv-undo-bar')).toBeNull();
  });

  it('in a Letter class the question says how the share moves', () => {
    COURSES[CID] = { ...COURSES[CID] };
    openList();
    COURSES[CID].gradingSystem = 'letter';
    COURSES[CID].gradeLevel = '11';
    click(ctl(QUIZ, 'up'));
    expect(question()[1]).toBe(
      '“Cell Quiz” will count 1.5× as much as work at Factor 1×. Its share of its category goes from ≈ 9% to ≈ 13%. This changes students’ grades. You can undo it.',
    );
    cancel();
  });

  it('a Category asks when it moves grades: into or out of 0%, or any move in a Letter class', async () => {
    openList();
    await settle();
    session.since();
    // Proficiency, between two categories that count: no grade moves.
    choose(ctl(LAB, 'category'), QUIZZES);
    expect(question()).toBeNull();
    await settle();
    expect(updates()).toEqual([[LAB, { category_id: QUIZZES }]]);
    choose(ctl(LAB, 'category'), PRACTICE);
    expect(question()).toEqual([
      'Change the Category?',
      '“Cell Lab” moves from Quizzes to Practice. Practice counts 0%, so it will count toward no grade. This changes students’ grades. You can undo it.',
    ]);
    cancel();
    choose(ctl(HUNT, 'category'), LABS);
    expect(question()[1]).toBe(
      '“Element Hunt” moves from Practice to Labs. It will start counting toward grades. This changes students’ grades. You can undo it.',
    );
    cancel();
    COURSES[CID].gradingSystem = 'letter';
    choose(ctl(QUIZ, 'category'), LABS);
    expect(question()[0]).toBe('Change the Category?');
    cancel();
    await settle();
    expect(updates()).toEqual([]);
  });

  it('a Date Assigned asks only when it crosses the end of a term', async () => {
    openList();
    await settle();
    session.since();
    enter(ctl(LAB, 'date'), '2026-09-12');
    expect(question()).toBeNull();
    await settle();
    enter(ctl(LAB, 'date'), '2026-10-02');
    expect(question()).toEqual([
      'Change the Date Assigned?',
      '“Cell Lab” moves out of Term 1’s grades. This changes students’ grades. You can undo it.',
    ]);
    confirmOk();
    enter(ctl(TEST, 'date'), '2026-09-29');
    expect(question()[1]).toBe(
      '“Atoms Test” moves into Term 1’s grades. This changes students’ grades. You can undo it.',
    );
    cancel();
    await settle();
    expect(updates()).toEqual([
      [LAB, { date_assigned: '2026-09-12' }],
      [LAB, { date_assigned: '2026-10-02' }],
    ]);
  });

  it('ticked rows: one question for all, naming how many move', () => {
    openList();
    tick(ctl(LAB, 'tick'), true);
    tick(ctl(QUIZ, 'tick'), true);
    choose(main().querySelector('[data-alv-bulk="factor"]'), '1');
    // Neither moves: Factor 1 already.
    expect(question()).toBeNull();
    choose(main().querySelector('[data-alv-bulk="category"]'), PRACTICE);
    expect(question()).toEqual([
      'Change the Category?',
      '2 assessments move to Practice. Practice counts 0%, so they will count toward no grade. This changes students’ grades. You can undo it.',
    ]);
    expect(document.getElementById('confirm-ok-btn').textContent).toBe('Set Category');
    cancel();
  });

  it('Title, Module, Due Date and Students Send never ask', () => {
    openList();
    enter(ctl(LAB, 'title'), 'Cell Lab 2');
    choose(ctl(LAB, 'module'), CHEM);
    enter(ctl(LAB, 'due'), '2026-12-24');
    expect(question()).toBeNull();
    expect(['factor', 'category', 'date'].every(f => !GradeChange.moves(CID, piece(LAB), f, piece(LAB)[f])));
  });
});

describe('Students Send', () => {
  it('shows only with Send Work on, and saves as the form does', () => {
    // Demo Mode keeps the choices with its sample work.
    session.signOut();
    session = { signOut() {} };
    window.isDemoMode = () => true;
    openList();
    expect(ctl(LAB, 'send')).toBeNull();
    saveDemoStudentWork(CID, { course: { send_work: true }, assessments: [], submissions: [] });
    setStudentPageSwitch(CID, true, 'on_return');
    PageAssignments.render();
    expect(ctl(LAB, 'send')).not.toBeNull();
    choose(ctl(LAB, 'send'), 'photos_files');
    const w = getAssessmentStudentWork(CID, LAB);
    expect(w.students_send).toBe('photos_files');
    expect(w.group_work).toBe('each');
  });
});

describe('Late Work', () => {
  /* Demo Mode with Send Work on: Cell Quiz closed (No, due ten days ago),
     Atoms Test open (due in five days), Cell Lab taking work with no due date. */
  function openWithWork() {
    session.signOut();
    session = { signOut() {} };
    window.isDemoMode = () => true;
    openList();
    saveDemoStudentWork(CID, { course: { send_work: true }, assessments: [], submissions: [] });
    setStudentPageSwitch(CID, true, 'on_return');
    const today = courseToday(CID);
    const day = n => shift(today, n);
    const list = getAssessments(CID);
    list.find(a => a.id === QUIZ).dueDate = day(-10);
    list.find(a => a.id === TEST).dueDate = day(5);
    saveAssessments(CID, list);
    const work = (id, patch) =>
      saveAssessmentStudentWork(CID, id, Object.assign({}, getAssessmentStudentWork(CID, id), patch));
    work(QUIZ, { students_send: 'photos', after_due: 'stop' });
    work(TEST, { students_send: 'photos' });
    work(LAB, { students_send: 'photos' });
    PageAssignments.render();
    return day;
  }
  function shift(d, n) {
    const x = new Date(d + 'T00:00:00Z');
    x.setUTCDate(x.getUTCDate() + n);
    return x.toISOString().slice(0, 10);
  }
  const late = id => [LateWork.setting(CID, id).after_due, LateWork.setting(CID, id).accept_until];
  const lateCell = id => main().querySelector('tr[data-alv-row="' + id + '"] [data-alv-late-cell]');

  it('shows after Students Send, with each setting, Closed only where students cannot send now', () => {
    openList();
    expect(main().querySelector('[data-alv-late-cell]')).toBeNull();
    expect(main().querySelector('[data-alv-filter="closed"]')).toBeNull();
    openWithWork();
    const heads = Array.from(main().querySelectorAll('.alv-table th')).map(th => th.textContent);
    expect(heads.indexOf('Late Work')).toBe(heads.indexOf('Students Send') + 1);
    expect(ctl(QUIZ, 'late').textContent).toBe('No');
    expect(lateCell(QUIZ).querySelector('.alv-sub.alv-warn').textContent).toBe('Closed');
    expect(ctl(TEST, 'late').textContent).toBe('Yes, Marked Late');
    expect(lateCell(TEST).querySelector('.alv-sub')).toBeNull();
    // No due date, or nothing to send: an empty cell.
    expect(lateCell(LAB).innerHTML).toBe('');
    expect(lateCell(HUNT).innerHTML).toBe('');
    // A menu of the choices, each with its icon; never a native select.
    expect(lateCell(TEST).querySelector('select')).toBeNull();
    const items = Array.from(lateCell(TEST).querySelectorAll('[role="menuitemradio"]'));
    expect(items.map(b => [b.textContent, !!b.querySelector('svg'), b.getAttribute('aria-checked')])).toEqual([
      ['Yes, Marked Late', true, 'true'],
      ['Until End of Term', true, 'false'],
      ['Until a Day…', true, 'false'],
      ['No', true, 'false'],
    ]);
  });

  it('saves a choice with Undo; Until a Day… saves only the day the teacher commits', () => {
    const day = openWithWork();
    click(ctl(TEST, 'late-stop'));
    expect(late(TEST)).toEqual(['stop', null]);
    expect(ctl(TEST, 'late').textContent).toBe('No');
    expect(main().querySelector('.alv-undo-bar span').textContent).toBe('Set Late Work of “Atoms Test” to No.');
    click(main().querySelector('.alv-undo-bar [data-alv-act="undo"]'));
    expect(late(TEST)).toEqual(['keep', null]);
    // Until a Day… saves nothing: an empty field from the due date.
    click(ctl(TEST, 'late-until'));
    expect(late(TEST)).toEqual(['keep', null]);
    const field = ctl(TEST, 'until');
    expect([field.type, field.getAttribute('min'), field.value]).toEqual(['date', day(5), '']);
    // Typing changes the field but saves and redraws nothing.
    enter(field, day(20));
    expect(late(TEST)).toEqual(['keep', null]);
    expect(ctl(TEST, 'until')).toBe(field);
    // Escape puts the setting back untouched.
    key(field, 'Escape');
    expect(ctl(TEST, 'until')).toBeNull();
    expect(late(TEST)).toEqual(['keep', null]);
    // A day before the due date is not saved on Enter.
    click(ctl(TEST, 'late-until'));
    enter(ctl(TEST, 'until'), day(1));
    key(ctl(TEST, 'until'), 'Enter');
    expect(late(TEST)).toEqual(['keep', null]);
    // A committed day is saved, with Undo.
    click(ctl(TEST, 'late-until'));
    enter(ctl(TEST, 'until'), day(20));
    key(ctl(TEST, 'until'), 'Enter');
    expect(late(TEST)).toEqual(['until', day(20)]);
    const words = 'Until ' + formatShortDate(day(20), courseToday(CID));
    expect(ctl(TEST, 'late').textContent).toBe(words);
    expect(ctl(TEST, 'late-until').textContent).toBe(words);
    expect(main().querySelector('.alv-undo-bar span').textContent).toBe(
      'Set Late Work of “Atoms Test” to ' + words + '.',
    );
    // The field opens on the piece's own day.
    click(ctl(TEST, 'late-until'));
    expect(ctl(TEST, 'until').value).toBe(day(20));
  });

  it('a closed piece with no due date shows its setting', () => {
    openWithWork();
    saveAssessmentStudentWork(
      CID,
      LAB,
      Object.assign({}, getAssessmentStudentWork(CID, LAB), { after_due: 'until', accept_until: '2020-08-02' }),
    );
    PageAssignments.render();
    expect(ctl(LAB, 'late').textContent).toBe('Until ' + formatShortDate('2020-08-02', courseToday(CID)));
    expect(lateCell(LAB).querySelector('.alv-sub.alv-warn').textContent).toBe('Closed');
  });

  it('Closed lists only the closed pieces; Reopen sets them Yes, Marked Late, and Undo puts them back', () => {
    openWithWork();
    tick(main().querySelector('[data-alv-filter="closed"]'), true);
    expect(rowIds()).toEqual([QUIZ]);
    const reopen = main().querySelector('[data-alv-late-reopen]');
    expect(reopen.textContent).toBe('Reopen It, Marked Late');
    click(reopen);
    expect(late(QUIZ)).toEqual(['keep', null]);
    expect(rowIds()).toEqual([]);
    expect(main().querySelector('.alv-undo-bar span').textContent).toBe('Reopened 1 assessment, Marked Late.');
    click(main().querySelector('.alv-undo-bar [data-alv-act="undo"]'));
    expect(late(QUIZ)).toEqual(['stop', null]);
    expect(rowIds()).toEqual([QUIZ]);
    // Clear List Filters turns it off.
    tick(main().querySelector('[data-alv-filter="closed"]'), false);
    tick(main().querySelector('[data-alv-filter="noDue"]'), true);
    tick(main().querySelector('[data-alv-filter="closed"]'), true);
    expect(rowIds()).toEqual([]);
    click(main().querySelector('[data-alv-act="clearFilters"]'));
    expect(rowIds()).toEqual([LAB, QUIZ, TEST, HUNT]);
  });
  /* The bar's menus (teacher/assign-list-bulk.js). */
  const bar = sel => main().querySelector('.alv-bar ' + sel);
  const dates = id => {
    const a = getAssessments(CID).find(x => x.id === id);
    return [a.date, a.dueDate || null];
  };

  it('Late Work… sets every ticked row, Until a Day… from the latest due date, with Undo', () => {
    const day = openWithWork();
    tick(ctl(QUIZ, 'tick'), true);
    tick(ctl(TEST, 'tick'), true);
    // Element Hunt takes nothing and Cell Lab has no due date: Late Work does not apply to them.
    tick(ctl(HUNT, 'tick'), true);
    tick(ctl(LAB, 'tick'), true);
    const list = getAssessments(CID);
    list.find(a => a.id === HUNT).dueDate = day(30);
    saveAssessments(CID, list);
    // One term holding every due date here.
    saveCourseConfig(CID, {
      ...getCourseConfig(CID),
      reportingTerms: [{ ordinal: 1, label: 'Term 1', starts_on: day(-60), ends_on: day(30) }],
    });
    PageAssignments.render();
    // Late Work… comes before Dates… on the bar.
    const menus = Array.from(main().querySelectorAll('.alv-bulk-btn')).map(b => b.textContent);
    expect(menus).toEqual(['Late Work…', 'Dates…']);
    // Menu buttons with an icon on each item, not native selects.
    expect(bar('[data-alv-f="bulk:late-menu"]').textContent).toBe('Late Work…');
    expect(
      Array.from(main().querySelectorAll('[data-alv-bulk-late]')).map(b => [b.textContent, !!b.querySelector('svg')]),
    ).toEqual([
      ['Yes, Marked Late', true],
      ['Until End of Term', true],
      ['Until a Day…', true],
      ['No', true],
    ]);
    click(bar('[data-alv-bulk-late="stop"]'));
    expect([late(HUNT), late(LAB)]).toEqual([
      ['keep', null],
      ['keep', null],
    ]);
    expect(bar('.alv-bar-done').textContent).toBe('Set Late Work for 2 assessments; 2 left as they were.');
    click(bar('[data-alv-act="undo"]'));
    click(bar('[data-alv-bulk-late="keep"]'));
    expect([late(QUIZ), late(TEST)]).toEqual([
      ['keep', null],
      ['keep', null],
    ]);
    expect(bar('.alv-bar-done').textContent).toBe('Set Late Work for 2 assessments; 2 left as they were.');
    click(bar('[data-alv-act="undo"]'));
    expect([late(QUIZ), late(TEST)]).toEqual([
      ['stop', null],
      ['keep', null],
    ]);
    // Until a Day… saves nothing until a day is committed; its earliest day is the latest due date.
    click(bar('[data-alv-bulk-late="until"]'));
    const field = bar('[data-alv-bulk-day="until"]');
    // The latest due date of the rows it applies to, not Element Hunt's.
    expect(field.getAttribute('min')).toBe(day(5));
    enter(field, day(9));
    expect(late(QUIZ)).toEqual(['stop', null]);
    key(field, 'Enter');
    expect([late(QUIZ), late(TEST)]).toEqual([
      ['until', day(9)],
      ['until', day(9)],
    ]);
    // Escape closes the field and changes nothing.
    click(bar('[data-alv-bulk-late="until"]'));
    key(bar('[data-alv-bulk-day="until"]'), 'Escape');
    expect(bar('[data-alv-bulk-day]')).toBeNull();
  });

  it('Late Work… → Until End of Term sets the rows a term holds, says how many were left, and Undo puts all back', () => {
    const day = openWithWork();
    saveCourseConfig(CID, {
      ...getCourseConfig(CID),
      reportingTerms: [{ ordinal: 1, label: 'Term 1', starts_on: day(-60), ends_on: day(3) }],
    });
    PageAssignments.render();
    tick(ctl(QUIZ, 'tick'), true);
    tick(ctl(TEST, 'tick'), true);
    tick(ctl(LAB, 'tick'), true);
    // Atoms Test is due after the term ends: left as it was, as is Cell Lab with no due date.
    click(bar('[data-alv-bulk-late="term"]'));
    expect([late(QUIZ), late(TEST), late(LAB)]).toEqual([
      ['term', null],
      ['keep', null],
      ['keep', null],
    ]);
    expect(bar('.alv-bar-done').textContent).toBe('Set Late Work for 1 assessment; 2 left as they were.');
    expect(ctl(QUIZ, 'late').textContent).toBe('Until End of Term');
    expect(ctl(QUIZ, 'late').getAttribute('title')).toBe(
      'Until End of Term, ' + formatShortDate(day(3), courseToday(CID)),
    );
    // Cell Quiz was due ten days ago; its term ends in three days: open, so not Closed.
    expect(lateCell(QUIZ).querySelector('.alv-sub')).toBeNull();
    // Atoms Test's menu leaves Until End of Term out: no term holds its due date.
    expect(ctl(TEST, 'late-term')).toBeNull();
    click(bar('[data-alv-act="undo"]'));
    expect([late(QUIZ), late(TEST)]).toEqual([
      ['stop', null],
      ['keep', null],
    ]);
    // A term already over: Closed, and Reopen's Undo restores Until End of Term.
    saveCourseConfig(CID, {
      ...getCourseConfig(CID),
      reportingTerms: [{ ordinal: 1, label: 'Term 1', starts_on: day(-60), ends_on: day(-2) }],
    });
    click(ctl(QUIZ, 'late-term'));
    expect(late(QUIZ)).toEqual(['term', null]);
    expect(lateCell(QUIZ).querySelector('.alv-sub.alv-warn').textContent).toBe('Closed');
    tick(main().querySelector('[data-alv-filter="closed"]'), true);
    expect(rowIds()).toEqual([QUIZ]);
    click(main().querySelector('[data-alv-late-reopen]'));
    expect(late(QUIZ)).toEqual(['keep', null]);
    click(bar('[data-alv-act="undo"]'));
    expect(late(QUIZ)).toEqual(['term', null]);
    // Its due date moved out of every term: the button and the ticked item both say Yes, Marked Late.
    tick(main().querySelector('[data-alv-filter="closed"]'), false);
    const list = getAssessments(CID);
    list.find(a => a.id === QUIZ).dueDate = day(40);
    saveAssessments(CID, list);
    PageAssignments.render();
    expect(ctl(QUIZ, 'late').textContent).toBe('Yes, Marked Late');
    expect(ctl(QUIZ, 'late-term')).toBeNull();
    expect(ctl(QUIZ, 'late-keep').getAttribute('aria-checked')).toBe('true');
    expect(getAssessmentStudentWork(CID, QUIZ, true).after_due).toBe('term');
  });

  it('Dates… moves every date of the ticked rows together, keeps other Late Work, and Undo puts them back', () => {
    const day = openWithWork();
    saveAssessmentStudentWork(
      CID,
      TEST,
      Object.assign({}, getAssessmentStudentWork(CID, TEST), { after_due: 'until', accept_until: day(9) }),
    );
    saveAssessmentStudentWork(
      CID,
      LAB,
      Object.assign({}, getAssessmentStudentWork(CID, LAB), { after_due: 'term', accept_until: null }),
    );
    PageAssignments.render();
    tick(ctl(QUIZ, 'tick'), true);
    tick(ctl(TEST, 'tick'), true);
    tick(ctl(LAB, 'tick'), true);
    const was = [QUIZ, TEST, LAB].map(dates);
    expect(Array.from(main().querySelectorAll('[data-alv-bulk-date]')).map(b => b.textContent)).toEqual([
      'Set Due Date',
      'All Dates 1 Day Later',
      'All Dates 1 Week Later',
      'All Dates 1 Day Earlier',
      'All Dates 1 Week Earlier',
    ]);
    click(bar('[data-alv-bulk-date="7"]'));
    expect(dates(QUIZ)).toEqual([AssignListBulk.shift(was[0][0], 7), day(-3)]);
    expect(dates(TEST)).toEqual([AssignListBulk.shift(was[1][0], 7), day(12)]);
    // No due date stays none.
    expect(dates(LAB)).toEqual([AssignListBulk.shift(was[2][0], 7), null]);
    expect(late(TEST)).toEqual(['until', day(16)]);
    expect(late(QUIZ)).toEqual(['stop', null]);
    expect(getAssessmentStudentWork(CID, LAB, true).after_due).toBe('term');
    expect(bar('.alv-bar-done').textContent).toBe('Moved all dates 1 week later for 3 assessments.');
    click(bar('[data-alv-act="undo"]'));
    expect([QUIZ, TEST, LAB].map(dates)).toEqual(was);
    expect(late(TEST)).toEqual(['until', day(9)]);
    // One day earlier.
    click(bar('[data-alv-bulk-date="-1"]'));
    expect(dates(TEST)).toEqual([AssignListBulk.shift(was[1][0], -1), day(4)]);
    expect(late(TEST)).toEqual(['until', day(8)]);
  });

  it('a move across a term’s end asks first, naming every piece it moves, in the words chosen; Cancel moves nothing', () => {
    openWithWork();
    const list = getAssessments(CID);
    list.find(a => a.id === QUIZ).date = '2026-09-25';
    list.find(a => a.id === LAB).date = '2026-09-28';
    saveAssessments(CID, list);
    PageAssignments.render();
    tick(ctl(LAB, 'tick'), true);
    tick(ctl(QUIZ, 'tick'), true);
    tick(ctl(HUNT, 'tick'), true);
    click(bar('[data-alv-bulk-date="7"]'));
    const card = document.querySelector('.confirm-card');
    expect(card.querySelector('.confirm-title').textContent).toBe('Change the Date Assigned?');
    expect(card.querySelector('.confirm-message').textContent).toBe(
      '“Cell Lab” and “Cell Quiz” move out of Term 1’s grades. This changes students’ grades. You can undo it.',
    );
    expect(document.getElementById('confirm-ok-btn').textContent).toBe('All Dates 1 Week Later');
    document.getElementById('confirm-cancel-btn').onclick();
    expect(dates(QUIZ)[0]).toBe('2026-09-25');
    click(bar('[data-alv-bulk-date="7"]'));
    confirmOk();
    expect(dates(QUIZ)[0]).toBe('2026-10-02');
  });
});

describe('order', () => {
  it('sorting changes nothing until Keep This Order; empty due dates go last', async () => {
    openList();
    await settle();
    session.since();
    click(main().querySelector('[data-alv-sort="due"]'));
    click(main().querySelector('[data-alv-sort="due"]'));
    expect(rowIds()).toEqual([TEST, QUIZ, LAB, HUNT]);
    expect(main().querySelector('[data-alv-grip]')).toBeNull();
    await settle();
    expect(updates()).toEqual([]);
    click(main().querySelector('[data-alv-act="keepOrder"]'));
    await settle();
    expect(
      getAssessments(CID)
        .slice()
        .sort((a, b) => a.display_order - b.display_order)
        .map(a => a.id),
    ).toEqual([TEST, QUIZ, LAB, HUNT]);
    expect(updates().map(([id, p]) => [id, p.display_order])).toEqual([
      [LAB, 3],
      [TEST, 1],
    ]);
    expect(rowIds()).toEqual([TEST, QUIZ, LAB, HUNT]);
  });

  it('Up and Down on the handle move a row one place and save the order', async () => {
    openList();
    await settle();
    session.since();
    key(ctl(LAB, 'grip'), 'ArrowDown');
    await settle();
    expect(rowIds()).toEqual([QUIZ, LAB, TEST, HUNT]);
    expect(updates().map(([id, p]) => [id, p.display_order])).toEqual([
      [LAB, 2],
      [QUIZ, 1],
    ]);
    key(ctl(LAB, 'grip'), 'ArrowUp');
    expect(rowIds()).toEqual([LAB, QUIZ, TEST, HUNT]);
  });
});

describe('filters', () => {
  it('Module, Term, Scoring and No Due Date narrow the rows; Select All ticks only those shown', () => {
    openList();
    choose(main().querySelector('[data-alv-filter="module"]'), CELLS);
    expect(rowIds()).toEqual([LAB, QUIZ]);
    choose(main().querySelector('[data-alv-filter="module"]'), '-');
    expect(rowIds()).toEqual([HUNT]);
    choose(main().querySelector('[data-alv-filter="module"]'), '');
    choose(main().querySelector('[data-alv-filter="term"]'), '1');
    expect(rowIds()).toEqual([TEST, HUNT]);
    choose(main().querySelector('[data-alv-filter="scoring"]'), 'points');
    expect(rowIds()).toEqual([TEST]);
    choose(main().querySelector('[data-alv-filter="scoring"]'), '');
    tick(main().querySelector('[data-alv-filter="noDue"]'), true);
    expect(rowIds()).toEqual([HUNT]);
    tick(main().querySelector('[data-alv-act="tickAll"]'), true);
    expect(main().querySelector('.alv-bar-n').textContent).toBe('1 Selected');
    tick(main().querySelector('[data-alv-filter="noDue"]'), false);
    expect(main().querySelector('.alv-count').textContent).toBe('2 of 4');
  });
});
