/**
 * The Assignments calendar, slice B1 (teacher/assign-calendar*.js;
 * docs/plans/assignments-calendar-plan.md, section B): the layout rules on
 * their own, then the calendar on the page behind the build flag
 * assignCalendar. The look and the fit are in e2e/assignments-calendar.spec.js.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { U, seedClass, clearClass, click, openAssignments, closePages } from './helpers/pin-save-paths.js';

const L = () => window.AssignCalendarLayout;
const day = iso => L().dayOf(iso);
const piece = (id, a, d, close) => ({ id, a: day(a), d: d ? day(d) : null, close: close === undefined ? null : close });

describe('the six weeks', () => {
  it('a month starts on the Sunday on or before its first day and shows 42 days', () => {
    const g = L().monthGrid('2026-12');
    expect(L().isoOf(g.start)).toBe('2026-11-29');
    expect(L().isoOf(g.end)).toBe('2027-01-09');
    expect(L().isoOf(g.first)).toBe('2026-12-01');
    expect(L().isoOf(g.last)).toBe('2026-12-31');
    // A month that starts on a Sunday starts there.
    expect(L().isoOf(L().monthGrid('2026-11').start)).toBe('2026-11-01');
  });

  it('moves a month across a year', () => {
    expect(L().addMonths('2026-12', 1)).toBe('2027-01');
    expect(L().addMonths('2027-01', -1)).toBe('2026-12');
  });

  it('reads a date as the same day in any zone', () => {
    expect(L().weekday(day('2026-12-01'))).toBe(2);
    expect(L().isoOf(day('2026-12-31'))).toBe('2026-12-31');
    expect(day('')).toBe(null);
  });
});

describe('the rows in a week', () => {
  const ws = day('2026-11-29'); // Sun Nov 29 to Sat Dec 5

  it('puts what happens this week first, by its day; then dated pieces passing through; then undated ones', () => {
    const pieces = [
      piece('undated', '2026-10-01', null),
      piece('through', '2026-11-01', '2026-12-20'),
      piece('dueThu', '2026-11-20', '2026-12-03'),
      piece('assignedMon', '2026-11-30', '2026-12-10'),
      piece('closesTue', '2026-11-10', '2026-11-20', day('2026-12-01')),
      piece('next week', '2026-12-07', '2026-12-09'),
    ];
    expect(
      L()
        .weekOrder(pieces, ws)
        .map(p => p.id),
    ).toEqual(['assignedMon', 'closesTue', 'dueThu', 'through', 'undated']);
  });

  it('shows three rows, then counts the rest behind "+ N More"; open, the week shows them all', () => {
    const pieces = ['a', 'b', 'c', 'd', 'e'].map(id => piece(id, '2026-11-30', '2026-12-04'));
    const shut = L().weekRows(pieces, ws);
    expect(shut.placed.map(x => x.lane)).toEqual([0, 1, 2]);
    expect(shut.hidden).toBe(2);
    expect(shut.rows).toBe(3);
    const open = L().weekRows(pieces, ws, { open: true });
    expect(open.placed.map(x => x.lane)).toEqual([0, 1, 2, 3, 4]);
    expect(open.hidden).toBe(0);
    expect(open.rows).toBe(5);
  });

  it('shares a row between pieces that do not meet', () => {
    const lay = L().weekRows([piece('mon', '2026-11-30', '2026-11-30'), piece('wed', '2026-12-02', '2026-12-03')], ws);
    expect(lay.placed.map(x => [x.piece.id, x.lane])).toEqual([
      ['mon', 0],
      ['wed', 0],
    ]);
  });

  it('always shows the selected piece, in a row that shows', () => {
    const pieces = ['a', 'b', 'c', 'd'].map(id => piece(id, '2026-11-30', '2026-12-04'));
    const lay = L().weekRows(pieces, ws, { sel: 'd' });
    expect(lay.placed.find(x => x.piece.id === 'd').lane).toBe(0);
    expect(lay.hidden).toBe(1);
  });

  it('keeps a piece in the row it had while it still fits there', () => {
    const memo = {};
    const pieces = [piece('a', '2026-11-30', '2026-12-04'), piece('b', '2026-11-30', '2026-12-04')];
    L().weekRows(pieces, ws, { memo });
    expect(memo['b:' + ws]).toBe(1);
    // a is gone from the week: b stays in its row.
    const lay = L().weekRows([pieces[1]], ws, { memo });
    expect(lay.placed[0].lane).toBe(1);
  });

  it('covers only the days of the week a piece is on', () => {
    const lay = L().weekRows([piece('long', '2026-11-01', '2026-12-20')], ws);
    expect([lay.placed[0].p, lay.placed[0].q]).toEqual([ws, ws + 6]);
  });
});

describe('the parts of a bar', () => {
  const ws = day('2026-11-29');
  const end = day('2027-01-09');

  it('runs from the date assigned to the due date, round at both ends', () => {
    expect(L().parts(piece('p', '2026-11-30', '2026-12-02'), ws, end)).toEqual([
      { kind: 'due', p: day('2026-11-30'), q: day('2026-12-02'), start: true, end: 'round' },
    ]);
  });

  it('stripes late work to its Until day', () => {
    expect(L().parts(piece('p', '2026-11-30', '2026-12-01', day('2026-12-03')), ws, end)).toEqual([
      { kind: 'due', p: day('2026-11-30'), q: day('2026-12-01'), start: true, end: '' },
      { kind: 'late', p: day('2026-12-02'), q: day('2026-12-03'), start: false, end: 'round' },
    ]);
  });

  it('runs Yes, Marked Late on past the week, dashed only at the last day shown', () => {
    const p = piece('p', '2026-11-30', '2026-12-01', Infinity);
    expect(L().parts(p, ws, end)[1]).toEqual({
      kind: 'late',
      p: day('2026-12-02'),
      q: day('2026-12-05'),
      start: false,
      end: '',
    });
    const last = day('2027-01-03');
    expect(L().parts(p, last, end)).toEqual([{ kind: 'late', p: last, q: end, start: false, end: 'open' }]);
  });

  it('draws a piece with no due date open from its date assigned', () => {
    const p = piece('p', '2026-12-02', null);
    expect(L().parts(p, ws, end)).toEqual([{ kind: 'due', p: day('2026-12-02'), q: ws + 6, start: true, end: '' }]);
    expect(L().parts(p, day('2027-01-03'), end)[0].end).toBe('open');
  });
});

describe('dates that do not line up', () => {
  const ws = day('2026-11-29');
  const end = day('2027-01-09');

  it('a piece due before its date assigned covers both days, from the due date to the date assigned', () => {
    const p = piece('back', '2026-12-03', '2026-12-01', day('2026-12-02'));
    expect(L().parts(p, ws, end)).toEqual([
      { kind: 'due', p: day('2026-12-01'), q: day('2026-12-03'), start: true, end: 'round' },
    ]);
    // Late work after the later day still shows.
    const late = piece('back', '2026-12-03', '2026-12-01', day('2026-12-04'));
    expect(L().parts(late, ws, end)[1]).toEqual({
      kind: 'late',
      p: day('2026-12-04'),
      q: day('2026-12-04'),
      start: false,
      end: 'round',
    });
    expect(window.AssignCalendarDraw.label({ ...p, title: 'Lab' })).toBe(
      'Lab, due Dec 1, before its date assigned Dec 3',
    );
  });

  it('a bar from December into January crosses the year in both months', () => {
    const p = piece('x', '2026-12-30', '2027-01-04');
    const lastDec = day('2027-01-03') - 7; // Sun Dec 27
    expect(L().parts(p, lastDec, end)).toEqual([
      { kind: 'due', p: day('2026-12-30'), q: day('2027-01-02'), start: true, end: '' },
    ]);
    const jan = L().monthGrid('2027-01');
    expect(L().isoOf(jan.start)).toBe('2026-12-27');
    expect(L().parts(p, jan.start + 7, jan.end)).toEqual([
      { kind: 'due', p: day('2027-01-03'), q: day('2027-01-04'), start: false, end: 'round' },
    ]);
  });
});

/* ── On the page ─────────────────────────────────────────── */
const CID = U(1);
const MOD = U(71);
const A1 = U(31);
const A2 = U(32);
const A3 = U(33);
const A4 = U(34);
const MOD2 = U(72);
const Q = U(41);
let wasDemo;

const iso = n => L().isoOf(n);
let today;

function seed() {
  today = day(courseToday(CID));
  seedClass(CID, {
    students: [{ id: U(11), firstName: 'Ava', lastName: 'Adams' }],
    learningMaps: {
      subjects: [],
      sections: [{ id: U(51), name: 'Question', tags: [{ id: Q, label: 'Question', text: 'Ask' }] }],
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    },
    modules: [
      { id: MOD, name: 'Chemistry', color: '#8b5cf6', sortOrder: 0 },
      { id: MOD2, name: 'Physics', sortOrder: 1 },
    ],
    assessments: [
      { id: A1, title: 'Density Lab', tagIds: [Q], date: iso(today), dueDate: iso(today + 2), moduleId: MOD },
      { id: A2, title: 'Unit <Quiz>', tagIds: [Q], date: iso(today), dueDate: iso(today + 1) },
      { id: A3, title: 'Reading Log', tagIds: [Q], date: iso(today) },
      { id: A4, title: 'Field Notes', tagIds: [Q], date: iso(today), dueDate: iso(today + 1), moduleId: MOD2 },
    ],
    courseConfigs: {
      student_page_enabled: true,
      reportingTerms: [{ ordinal: 1, label: 'Term 1', starts_on: iso(today - 30), ends_on: iso(today + 3) }],
    },
  });
  saveDemoStudentWork(CID, {
    course: { send_work: true },
    assessments: [
      { id: A1, students_send: 'photos', after_due: 'until', accept_until: iso(today + 4) },
      { id: A2, students_send: 'photos', after_due: 'stop' },
      { id: A4, students_send: 'photos', after_due: 'keep' },
    ],
    submissions: [],
  });
}

// mount() clears localStorage, so the device's keys are set as the class is seeded.
const seedWith = (keys, more) => () => {
  Object.entries(keys).forEach(([k, v]) => localStorage.setItem(k, v));
  seed();
  if (more) more();
};
const FLAG = { 'fv-build-assignCalendar': '1' };

const moreItems = () =>
  Array.from(document.querySelectorAll('.atb-more-wrap .assess-menu-item')).map(b => b.textContent.trim());
// The page is drawn: its toolbar's ⋯ menu is there.
const settled = () => vi.waitFor(() => expect(document.querySelector('.atb-more-wrap')).not.toBeNull());
const openCalendar = () => click(document.querySelector('.atb-more-wrap [data-acal="open"]'));

beforeEach(() => {
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
  localStorage.clear();
  AssignList.setView(false);
  AssignCalendar.setOn(false);
});
afterEach(() => {
  closePages();
  clearClass(CID);
  localStorage.clear();
  AssignList.setView(false);
  AssignCalendar.setOn(false);
  window.isDemoMode = wasDemo;
});

describe('the way in and out', () => {
  it('a calendar left open opens again with the page, and is kept on the device', async () => {
    openAssignments(
      seedWith({}, () => AssignCalendar.setOn(true)),
      CID,
    );
    await settled();
    expect(localStorage.getItem('fv-assign-calendar')).toBe('1');
    expect(document.querySelector('#main .acal-page')).not.toBeNull();
  });

  it('Calendar with its icon beside Bulk Edit; Back to List where Done Editing sits; back to the cards', async () => {
    openAssignments(seedWith(FLAG), CID);
    await settled();
    expect(moreItems()).toEqual(['Expand All', 'Bulk Edit', 'Calendar', 'Rubrics']);
    const item = document.querySelector('.atb-more-wrap [data-acal="open"]');
    expect(item.firstElementChild.tagName.toLowerCase()).toBe('svg');
    openCalendar();
    expect(AssignCalendar.on()).toBe(true);
    expect(document.querySelector('#main .acal-page')).not.toBeNull();
    expect(document.querySelector('#main .assess-card')).toBeNull();
    const back = document.querySelector('.atb-end > [data-acal="close"]');
    expect(back.textContent).toBe('Back to List');
    expect(back.firstElementChild.tagName.toLowerCase()).toBe('svg');
    expect(moreItems()).toEqual(['Rubrics']);
    // The rest of the top bar is as it was.
    expect(document.querySelector('.atb-new [data-action="showNewForm"]').textContent).toBe('+ New Assessment');
    expect(document.querySelector('.atb-search')).not.toBeNull();
    click(back);
    expect(AssignCalendar.on()).toBe(false);
    expect(document.querySelector('#main .acal-page')).toBeNull();
    expect(document.querySelectorAll('#main .assess-card').length).toBe(4);
    expect(document.querySelector('.atb-end > [data-acal="close"]')).toBeNull();
  });
});

describe('the month', () => {
  beforeEach(async () => {
    openAssignments(seedWith(FLAG), CID);
    await settled();
    openCalendar();
  });

  it('opens on the month holding today, with today marked; previous, next and Today move it', () => {
    const month = () => document.querySelector('.acal-month').textContent;
    const now = AssignCalendar.monthName(courseToday(CID).slice(0, 7));
    expect(month()).toBe(now);
    expect(document.querySelector('.acal-day.is-today').dataset.day).toBe(courseToday(CID));
    expect(document.querySelectorAll('.acal-week').length).toBe(6);
    expect(document.querySelectorAll('.acal-day').length).toBe(42);
    click(document.querySelector('[data-acal="next"]'));
    expect(month()).toBe(AssignCalendar.monthName(L().addMonths(courseToday(CID).slice(0, 7), 1)));
    click(document.querySelector('[data-acal="prev"]'));
    click(document.querySelector('[data-acal="prev"]'));
    expect(month()).toBe(AssignCalendar.monthName(L().addMonths(courseToday(CID).slice(0, 7), -1)));
    click(document.querySelector('[data-acal="today"]'));
    expect(month()).toBe(now);
    expect(document.querySelector('[data-acal="today"]').textContent).toBe('Today');
    expect(document.querySelector('[data-acal="today"] svg')).not.toBeNull();
  });

  it('draws a bar per piece as a button that selects it, the title escaped', () => {
    const bars = Array.from(document.querySelectorAll('.acal-bar'));
    expect(bars.every(b => b.tagName === 'BUTTON' && b.dataset.acal === 'bar')).toBe(true);
    const ids = new Set(bars.map(b => b.dataset.aid));
    expect([...ids].sort()).toEqual([A1, A2, A3, A4].sort());
    const quiz = bars.find(b => b.dataset.aid === A2);
    expect(quiz.querySelector('.acal-title').textContent).toBe('Unit <Quiz>');
    expect(quiz.innerHTML).toContain('Unit &lt;Quiz&gt;');
  });

  it('stripes late work to the Until day, none for No, and leaves an undated piece open', () => {
    const first = aid => document.querySelector('.acal-bar[data-aid="' + aid + '"]');
    // Until: the stripe is there.
    expect(document.querySelectorAll('.acal-bar[data-aid="' + A1 + '"] .acal-late').length).toBeGreaterThan(0);
    // No: none.
    expect(document.querySelectorAll('.acal-bar[data-aid="' + A2 + '"] .acal-late').length).toBe(0);
    // No due date: no stripe, no round end.
    expect(document.querySelectorAll('.acal-bar[data-aid="' + A3 + '"] .acal-late').length).toBe(0);
    expect(first(A3).classList.contains('is-end')).toBe(false);
    // The module's colour; grey for none.
    expect(first(A1).closest('.acal-piece').getAttribute('style')).toContain('--acal-rgb:139,92,246');
    expect(first(A2).closest('.acal-piece').getAttribute('style')).toContain('--acal-rgb:142,142,147');
    // A module with no colour of its own takes the app's module colour, never grey.
    expect(first(A4).closest('.acal-piece').getAttribute('style')).toContain('--acal-rgb:99,102,241');
    // Yes, Marked Late: striped on to the last day shown, dashed there.
    const keep = Array.from(document.querySelectorAll('.acal-bar[data-aid="' + A4 + '"]'));
    expect(keep[0].querySelector('.acal-late')).not.toBeNull();
    expect(keep[keep.length - 1].classList.contains('is-open')).toBe(true);
    expect(keep[0].getAttribute('aria-label')).toContain('late work taken, marked late');
    // A piece in no module is shown, so the key names No Module.
    const keys = Array.from(document.querySelectorAll('.acal-key-item')).map(k => k.textContent);
    expect(keys).toEqual(['No Module', 'Assigned to Due', 'Late Work']);
    expect(first(A1).getAttribute('aria-label')).toContain('late work until');
  });

  it('marks the end of the term beside the day number', () => {
    const term = document.querySelector('.acal-day.is-term');
    expect(term.dataset.day).toBe(iso(today + 3));
    expect(term.querySelector('.acal-flag').textContent).toBe('Term 1 Ends');
  });

  it('a module in the foot hides and shows its bars, and the class remembers it on the device', () => {
    const mod = () => document.querySelector('.acal-mod[data-acal-mod="' + MOD + '"]');
    expect(mod().textContent).toBe('Chemistry');
    expect(mod().getAttribute('aria-pressed')).toBe('true');
    click(mod());
    expect(document.querySelector('.acal-bar[data-aid="' + A1 + '"]')).toBeNull();
    expect(mod().classList.contains('is-hidden')).toBe(true);
    expect(mod().getAttribute('aria-pressed')).toBe('false');
    expect(JSON.parse(localStorage.getItem('gb-assign-cal-hidden-' + CID))).toEqual([MOD]);
    click(mod());
    expect(document.querySelector('.acal-bar[data-aid="' + A1 + '"]')).not.toBeNull();
    expect(localStorage.getItem('gb-assign-cal-hidden-' + CID)).toBeNull();
    const key = Array.from(document.querySelectorAll('.acal-key-item')).map(k => k.textContent);
    expect(key).toEqual(['No Module', 'Assigned to Due', 'Late Work']);
  });
});

describe('what the calendar reads', () => {
  it('starts a piece with no date assigned on its due date, and leaves out one with neither date', async () => {
    openAssignments(
      seedWith(FLAG, () =>
        saveAssessments(
          CID,
          getAssessments(CID).concat([
            { id: U(61), title: 'Due Only', tagIds: [Q], dueDate: iso(today + 2) },
            { id: U(62), title: 'No Dates', tagIds: [Q] },
          ]),
        ),
      ),
      CID,
    );
    await settled();
    const got = AssignCalendar.pieces(CID, getAssessments(CID));
    const dueOnly = got.find(p => p.id === U(61));
    expect([dueOnly.a, dueOnly.d]).toEqual([today + 2, today + 2]);
    expect(got.find(p => p.id === U(62))).toBeUndefined();
  });

  it('names both terms when two end on one day', async () => {
    openAssignments(
      seedWith(FLAG, () =>
        saveCourseConfig(CID, {
          ...getCourseConfig(CID),
          reportingTerms: [
            { ordinal: 1, label: 'Term 1', starts_on: iso(today - 30), ends_on: iso(today + 3) },
            { ordinal: 2, label: 'Semester 1', starts_on: iso(today - 60), ends_on: iso(today + 3) },
          ],
        }),
      ),
      CID,
    );
    await settled();
    openCalendar();
    expect(document.querySelector('.acal-day.is-term .acal-flag').textContent).toBe('Term 1 Ends, Semester 1 Ends');
  });
});

describe('more than three rows', () => {
  it('"+ N More" opens the week and "Show Less" closes it', async () => {
    openAssignments(
      seedWith(FLAG, () => {
        const list = [1, 2, 3, 4, 5].map(n => ({
          id: U(80 + n),
          title: 'Piece ' + n,
          tagIds: [Q],
          date: iso(today),
          dueDate: iso(today),
        }));
        saveAssessments(CID, getAssessments(CID).concat(list));
      }),
      CID,
    );
    await settled();
    openCalendar();
    const more = () => document.querySelector('.acal-day.is-today').closest('.acal-week').querySelector('.acal-more');
    // Nine pieces cover today: three rows show, six wait.
    expect(more().textContent).toBe('+ 6 More');
    expect(more().getAttribute('aria-expanded')).toBe('false');
    click(more());
    expect(more().textContent).toBe('Show Less');
    expect(more().getAttribute('aria-expanded')).toBe('true');
    click(more());
    expect(more().textContent).toBe('+ 6 More');
  });

  it('with every week open, no two bars in a row share a day', async () => {
    openAssignments(
      seedWith(FLAG, () => {
        const list = [1, 2, 3, 4, 5, 6].map(n => ({
          id: U(90 + n),
          title: 'Piece ' + n,
          tagIds: [Q],
          date: iso(today - n),
          dueDate: iso(today + n),
        }));
        saveAssessments(CID, getAssessments(CID).concat(list));
      }),
      CID,
    );
    await settled();
    openCalendar();
    while (document.querySelector('.acal-more[aria-expanded="false"]'))
      click(document.querySelector('.acal-more[aria-expanded="false"]'));
    document.querySelectorAll('.acal-week').forEach(week => {
      const taken = {};
      week.querySelectorAll('.acal-piece').forEach(bar => {
        const [, from, to] = /grid-column:(\d+) \/ (\d+)/.exec(bar.getAttribute('style'));
        const row = /grid-row:(\d+)/.exec(bar.getAttribute('style'))[1];
        for (let c = Number(from); c < Number(to); c++) {
          expect(taken[row + ':' + c]).toBeUndefined();
          taken[row + ':' + c] = bar.dataset.aid;
        }
      });
    });
  });
});
