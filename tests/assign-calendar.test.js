/**
 * The Assignments calendar, slice B1 (teacher/assign-calendar*.js;
 * docs/plans/assignments-calendar-plan.md, section B): the layout rules on
 * their own, then the calendar on the page behind the build flag
 * assignCalendar. The look and the fit are in e2e/assignments-calendar.spec.js.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { U, seedClass, clearClass, click, key, openAssignments, closePages } from './helpers/pin-save-paths.js';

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

  /* Selecting never moves another bar (the orchestrator, Dec 2): rows take no selection; a piece
     being dragged shows in a row of its own past the three, and the others keep theirs. */
  it('a dragged piece behind + N More shows in a fourth row; no other piece moves', () => {
    const pieces = ['a', 'b', 'c', 'd'].map(id => piece(id, '2026-11-30', '2026-12-04'));
    const rows = lay => lay.placed.map(x => [x.piece.id, x.lane]);
    const plain = L().weekRows(pieces, ws);
    expect(rows(plain)).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 2],
    ]);
    expect(plain.hidden).toBe(1);
    const lifted = L().weekRows(pieces, ws, { lift: 'd' });
    expect(rows(lifted)).toEqual([...rows(plain), ['d', 3]]);
    expect(lifted.hidden).toBe(0);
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

/* Long late work fades (Colin, Dec 2): late work within 7 days of the due
   date is drawn to its last day; longer is drawn one day, its first late
   day, fading out across it ("just a single day rather than a week"), and
   the bar leaves the weeks after, except the week it ends in. Selected, a
   bar shows its whole length. */
describe('long late work fades', () => {
  // Tue Dec 1 2026 is due. Weeks: Nov 29, Dec 6, Dec 13, ... Jan 24.
  const W1 = day('2026-11-29');
  const W2 = day('2026-12-06');
  const W3 = day('2026-12-13');
  const JAN = day('2027-01-24');
  const END = day('2027-01-30');
  const due = (id, close, late) => ({ ...piece(id, '2026-11-30', '2026-12-01', close), late, title: id });
  const shown = (pieces, ws, sel) =>
    L()
      .weekRows(pieces, ws, { sel })
      .placed.map(x => [x.piece.id, L().isoOf(x.p), L().isoOf(x.q)]);
  const lateOf = (p, ws, sel) =>
    L()
      .parts(L().view([p], sel)[0], ws, END)
      .find(b => b.kind === 'late');

  it('an Until day 5 days out is drawn to that day, with no fade', () => {
    const p = due('five', day('2026-12-06'), 'until');
    expect(L().isLong(p)).toBe(false);
    expect(shown([p], W2)).toEqual([['five', '2026-12-06', '2026-12-06']]);
    expect(lateOf(p, W2)).toEqual({
      kind: 'late',
      p: day('2026-12-06'),
      q: day('2026-12-06'),
      start: false,
      end: 'round',
    });
    expect(shown([p], W3)).toEqual([]);
    // Exactly 7 days out is still drawn as it is, to its day.
    const seven = due('seven', day('2026-12-08'), 'until');
    expect(L().isLong(seven)).toBe(false);
    expect(shown([seven], W2)).toEqual([['seven', '2026-12-06', '2026-12-08']]);
    expect(lateOf(seven, W2).fade).toBeUndefined();
  });

  const latesOf = (p, ws) =>
    L()
      .parts(L().view([p])[0], ws, END)
      .filter(b => b.kind === 'late');
  const endMark = c => ({
    kind: 'late',
    p: c,
    q: c,
    start: false,
    end: 'round',
    fade: [
      [0, 0],
      [0.5, 1],
      [1, 1],
    ],
  });
  // The one day drawn after the due date: full at its start, nothing at its end.
  const oneDay = c => ({
    kind: 'late',
    p: c,
    q: c,
    start: false,
    end: 'fade',
    fade: [
      [0, 1],
      [1, 0],
    ],
  });

  it('an Until day 10 days out is drawn one day, fading across it, then its last day marked', () => {
    const p = due('ten', day('2026-12-11'), 'until');
    expect(L().isLong(p)).toBe(true);
    // The day after the due date, Wed Dec 2, fades out; nothing after it that week.
    expect(shown([p], W1)).toEqual([['ten', '2026-11-30', '2026-12-02']]);
    expect(latesOf(p, W1)).toEqual([oneDay(day('2026-12-02'))]);
    // Fri Dec 11 alone, fading in, its end round.
    expect(shown([p], W2)).toEqual([['ten', '2026-12-11', '2026-12-11']]);
    expect(latesOf(p, W2)).toEqual([endMark(day('2026-12-11'))]);
    expect(shown([p], W3)).toEqual([]);
    // Its words name the real day.
    expect(window.AssignCalendarDraw.label(p)).toBe('ten, Nov 30 to Dec 1, late work until Dec 11');
  });

  it('due Mon Dec 7, Until Tue Dec 15: Tue Dec 8 fades, and Tue Dec 15 is marked the week after', () => {
    const p = { ...piece('tue', '2026-12-07', '2026-12-07', day('2026-12-15')), late: 'until', title: 'tue' };
    expect(shown([p], W2)).toEqual([['tue', '2026-12-07', '2026-12-08']]);
    expect(latesOf(p, W2)).toEqual([oneDay(day('2026-12-08'))]);
    expect(shown([p], W3)).toEqual([['tue', '2026-12-15', '2026-12-15']]);
    expect(latesOf(p, W3)).toEqual([endMark(day('2026-12-15'))]);
    // The bar's end is round: it is not open-ended.
    const at = L().weekRows([p], W3).placed[0];
    expect(window.AssignCalendarBars.html(at, W3, END, {})).toContain('acal-bar is-end');
  });

  it('counts from the later of the due date and the date assigned', () => {
    // Due Dec 1 but assigned Dec 3: late work starts after Dec 3, so Until Dec 10 is within 7 days.
    const back = { ...piece('back', '2026-12-03', '2026-12-01', day('2026-12-10')), late: 'until' };
    expect(L().isLong(back)).toBe(false);
    expect(L().isLong({ ...back, close: day('2026-12-11') })).toBe(true);
    // Its one day drawn is its first late day, Dec 4.
    expect(L().view([{ ...back, close: Infinity }])[0].cut).toBe(day('2026-12-04'));
    expect(latesOf({ ...back, close: Infinity }, W1)).toEqual([oneDay(day('2026-12-04'))]);
  });

  it('Yes, Marked Late fades the same way and is gone from the weeks after', () => {
    const p = due('keep', Infinity, 'keep');
    expect(shown([p], W1)).toEqual([['keep', '2026-11-30', '2026-12-02']]);
    expect(lateOf(p, W1)).toEqual(oneDay(day('2026-12-02')));
    for (let ws = W2; ws <= JAN; ws += 7) expect(shown([p], ws)).toEqual([]);
    expect(window.AssignCalendarDraw.label(p)).toBe('keep, Nov 30 to Dec 1, late work, no last day');
  });

  it('Until End of Term fades, then shows again on the term’s last day alone, fading in', () => {
    const p = due('term', day('2027-01-26'), 'term');
    expect(lateOf(p, W1)).toEqual(oneDay(day('2026-12-02')));
    expect(shown([p], W2)).toEqual([]);
    expect(shown([p], JAN - 7)).toEqual([]);
    expect(shown([p], JAN)).toEqual([['term', '2027-01-26', '2027-01-26']]);
    expect(latesOf(p, JAN)).toEqual([endMark(day('2027-01-26'))]);
    expect(window.AssignCalendarDraw.label(p)).toBe('term, Nov 30 to Dec 1, late work until the end of term, Jan 26');
  });

  it('due on a Saturday, the day that fades is the next week’s Sunday', () => {
    const p = { ...piece('sat', '2026-12-07', '2026-12-12', Infinity), late: 'keep' };
    // Its own week: the bar runs on past Saturday, with no late part there.
    expect(latesOf(p, W2)).toEqual([]);
    expect(L().parts(L().view([p])[0], W2, END)[0].end).toBe('');
    expect(shown([p], W3)).toEqual([['sat', '2026-12-13', '2026-12-13']]);
    expect(latesOf(p, W3)).toEqual([oneDay(W3)]);
    expect(shown([p], W3 + 7)).toEqual([]);
  });

  /* Selected (the orchestrator, Dec 2): its rows and drawn days do not change; its late work runs on
     as a thin track to its real end, with its Until handle there. */
  it('selected, its rows and days stay; a track runs to its Until day, its handle on that day', () => {
    const p = { ...due('ten', day('2026-12-11'), 'until'), takes: true };
    for (const ws of [W1, W2, W3]) expect(shown([p], ws, 'ten')).toEqual(shown([p], ws));
    expect(L().track(p, W1, END)).toEqual([day('2026-12-02'), day('2026-12-05')]);
    expect(L().track(p, W2, END)).toEqual([day('2026-12-06'), day('2026-12-11')]);
    expect(L().track(p, W3, END)).toBeNull();
    // The handle on the track's last day, in its own row.
    const html = window.AssignCalendarBars.trackHtml(p, 1, L().track(p, W2, END), W2, END, true);
    expect(html).toContain('class="acal-track"');
    expect(html).toContain('grid-row:2;');
    expect(html).toContain('acal-hdl acal-hdl-u');
    expect(html).toContain('aria-label="Until Dec 11, Left or Right Arrow to move it"');
    // Yes, Marked Late: on to the last day shown.
    expect(L().track(due('keep', Infinity, 'keep'), JAN, END)).toEqual([JAN, END]);
    // Short late work has no track: it is drawn to its day.
    expect(L().track(due('five', day('2026-12-06'), 'until'), W2, END)).toBeNull();
  });

  it('rows pack again: a later week holds only what is on it', () => {
    const old = [due('a', Infinity, 'keep'), due('b', day('2026-12-20'), 'until'), due('c', Infinity, 'keep')];
    const now = piece('now', '2026-12-14', '2026-12-16');
    const lay = L().weekRows(old.concat([now]), W3);
    expect(lay.placed.map(x => [x.piece.id, x.lane])).toEqual([['now', 0]]);
    expect(lay.hidden).toBe(0);
    // b ends on Sun Dec 20: it shows that day alone in its week, in the first row.
    expect(shown(old, W3 + 7)).toEqual([['b', '2026-12-20', '2026-12-20']]);
  });

  it('a fading part is drawn with its fade as a mask, weekends at their own width', () => {
    const p = due('ten', day('2026-12-11'), 'until');
    const at = L().weekRows([p], W1).placed[0];
    const html = window.AssignCalendarBars.html(at, W1, END, {});
    expect(html).toContain('class="acal-late is-fade"');
    // Wed Dec 2, a weekday alone: full at its left edge, out to nothing at its right.
    expect(html).toContain('--acal-fade:linear-gradient(to right, rgba(0,0,0,1) 0%, rgba(0,0,0,0) calc(100%))');
    expect(html).toContain('title="ten, late work until Dec 11"');
    // Sun Dec 13 (a weekend) alone, for one due on a Saturday.
    const sat = { ...piece('sat', '2026-12-07', '2026-12-12', Infinity), late: 'keep', title: 'sat' };
    const satAt = L().weekRows([sat], W3).placed[0];
    expect(window.AssignCalendarBars.html(satAt, W3, END, {})).toContain(
      '--acal-fade:linear-gradient(to right, rgba(0,0,0,1) 0%, rgba(0,0,0,0) calc(1 * var(--acal-wknd)))',
    );
  });
});

/* The late work's line has 3:1 against every day it sits on, for every
   module colour the app gives and for grey (WCAG 1.4.11). */
describe('the late work’s line', () => {
  const lum = c =>
    c
      .map(x => x / 255)
      .map(s => (s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)))
      .reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };
  const COLORS = [
    '#6366f1',
    '#06b6d4',
    '#10b981',
    '#f59e0b',
    '#ef4444',
    '#8b5cf6',
    '#ec4899',
    '#14b8a6',
    '#f97316',
    '#64748b',
    '#ffff00',
    '#000000',
    null,
  ];
  for (const dark of [false, true]) {
    it(`keeps 3:1 against the day in ${dark ? 'dark' : 'light'} mode`, () => {
      const days = dark ? ['#2c2c2e', '#1c1c1e', '#3e3e42'] : ['#ffffff', '#f5f5f7', '#eeeff2', '#efeff0'];
      COLORS.forEach(c => {
        const ink = window.AssignCalendarDraw.inkOf(window.AssignCalendarDraw.rgbOf(c), dark).split(',').map(Number);
        days.forEach(d => expect(ratio(ink, hex(d)), c + ' on ' + d).toBeGreaterThanOrEqual(3));
      });
    });
  }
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
const openCalendar = () => click(document.querySelector('.assess-toolbar [data-aview="calendar"]'));

// A Tuesday. The pieces are dated from today and some checks read the first
// week's row, which a Friday or Saturday pushes into the next week.
const PINNED_NOW = new Date('2026-12-08T19:00:00Z');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(PINNED_NOW);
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
  vi.useRealTimers();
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

  it('Calendar in the views beside Assess and Bulk Edit; Assess goes back to the cards; nothing in ⋯', async () => {
    openAssignments(seedWith(FLAG), CID);
    await settled();
    const tabs = () =>
      Array.from(document.querySelectorAll('.assess-toolbar .atb-views [role="tab"]')).map(b => [
        b.textContent,
        b.getAttribute('aria-selected'),
      ]);
    expect(tabs()).toEqual([
      ['Assess', 'true'],
      ['Calendar', 'false'],
      ['Bulk Edit', 'false'],
    ]);
    // ⋯ holds no way to another view.
    expect(moreItems()).toEqual(['Expand All', 'Rubrics']);
    openCalendar();
    expect(AssignCalendar.on()).toBe(true);
    expect(document.querySelector('#main .acal-page')).not.toBeNull();
    expect(document.querySelector('#main .assess-card')).toBeNull();
    expect(tabs()).toEqual([
      ['Assess', 'false'],
      ['Calendar', 'true'],
      ['Bulk Edit', 'false'],
    ]);
    // No Back to List, no Done Editing: the switch is the way out.
    expect(document.querySelector('.assess-toolbar [data-acal], .assess-toolbar [data-alv-view]')).toBeNull();
    expect(moreItems()).toEqual(['Rubrics']);
    // The rest of the top bar is as it was.
    expect(document.querySelector('.atb-new [data-action="showNewForm"]').textContent).toBe('+ New Assessment');
    expect(document.querySelector('.atb-search')).not.toBeNull();
    click(document.querySelector('.assess-toolbar [data-aview="assess"]'));
    expect(AssignCalendar.on()).toBe(false);
    expect(localStorage.getItem('fv-assign-calendar')).toBeNull();
    expect(document.querySelector('#main .acal-page')).toBeNull();
    expect(document.querySelectorAll('#main .assess-card').length).toBe(4);
    expect(tabs()[0]).toEqual(['Assess', 'true']);
  });

  it('from the calendar straight to Bulk Edit, and back: one view at a time, each kept on the device', async () => {
    openAssignments(seedWith(FLAG), CID);
    await settled();
    openCalendar();
    click(document.querySelector('.assess-toolbar [data-aview="bulk"]'));
    expect(AssignCalendar.on()).toBe(false);
    expect(AssignList.on()).toBe(true);
    expect(localStorage.getItem('fv-assign-calendar')).toBeNull();
    expect(localStorage.getItem('fv-assign-view')).toBe('list');
    expect(document.querySelector('#main .alv-page')).not.toBeNull();
    openCalendar();
    expect(AssignList.on()).toBe(false);
    expect(AssignCalendar.on()).toBe(true);
    expect(localStorage.getItem('fv-assign-view')).toBeNull();
    expect(localStorage.getItem('fv-assign-calendar')).toBe('1');
    expect(document.querySelector('#main .acal-page')).not.toBeNull();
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

  // Every week open: four pieces assigned today fill more than a week's three rows.
  const openAll = () => {
    while (document.querySelector('.acal-more[aria-expanded="false"]'))
      click(document.querySelector('.acal-more[aria-expanded="false"]'));
  };

  it('draws a bar per piece as a button that selects it, the title escaped', () => {
    openAll();
    const bars = Array.from(document.querySelectorAll('.acal-bar'));
    expect(bars.every(b => b.tagName === 'BUTTON' && b.dataset.acal === 'bar')).toBe(true);
    const ids = new Set(bars.map(b => b.dataset.aid));
    expect([...ids].sort()).toEqual([A1, A2, A3, A4].sort());
    const quiz = bars.find(b => b.dataset.aid === A2);
    expect(quiz.querySelector('.acal-title').textContent).toBe('Unit <Quiz>');
    // The name in its own span, so a short bar ends it in an ellipsis.
    expect(quiz.querySelector('.acal-title > .acal-name').textContent).toBe('Unit <Quiz>');
    expect(quiz.innerHTML).toContain('Unit &lt;Quiz&gt;');
  });

  it('stripes late work to the Until day, none for No, and leaves an undated piece open', () => {
    openAll();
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
    // Yes, Marked Late: one day of stripe that fades out, its words saying it has no last day.
    const bars = () => Array.from(document.querySelectorAll('.acal-bar[data-aid="' + A4 + '"]'));
    let keep = bars();
    expect(keep[0].querySelector('.acal-late')).not.toBeNull();
    expect(keep[keep.length - 1].querySelector('.acal-late.is-fade')).not.toBeNull();
    expect(keep.some(b => b.classList.contains('is-open'))).toBe(false);
    expect(keep[0].getAttribute('aria-label')).toContain('late work, no last day');
    expect(keep[0].getAttribute('title')).toBe('Field Notes, late work, no last day');
    // Selected: its bars stay as they were; a dashed track runs on to the last day shown.
    const drawn = keep.map(b => b.closest('.acal-piece').getAttribute('style'));
    click(keep[0]);
    keep = bars();
    expect(keep.map(b => b.closest('.acal-piece').getAttribute('style'))).toEqual(drawn);
    const tracks = Array.from(document.querySelectorAll('.acal-track[data-aid="' + A4 + '"]'));
    expect(tracks.length).toBeGreaterThan(0);
    expect(tracks[tracks.length - 1].getAttribute('style')).toMatch(/grid-column:\d+ \/ 8;/);
    expect(tracks.every(t => t.querySelector('.acal-track-line'))).toBe(true);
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

describe('long late work on the page', () => {
  const T1 = U(65);
  const T2 = U(66);
  const LONG = U(67);
  beforeEach(async () => {
    openAssignments(
      seedWith(FLAG, () => {
        saveAssessments(
          CID,
          getAssessments(CID).concat([
            { id: T1, title: 'Term Held', tagIds: [Q], date: iso(today), dueDate: iso(today + 1) },
            { id: T2, title: 'Term Not Held', tagIds: [Q], date: iso(today), dueDate: iso(today + 10) },
            { id: LONG, title: 'Long Until', tagIds: [Q], date: iso(today), dueDate: iso(today + 1), moduleId: MOD },
          ]),
        );
        saveAssessmentStudentWork(CID, T1, { students_send: 'photos', after_due: 'term' });
        saveAssessmentStudentWork(CID, T2, { students_send: 'photos', after_due: 'term' });
        saveAssessmentStudentWork(CID, LONG, {
          students_send: 'photos',
          after_due: 'until',
          accept_until: iso(today + 11),
        });
      }),
      CID,
    );
    await settled();
    openCalendar();
    while (document.querySelector('.acal-more[aria-expanded="false"]'))
      click(document.querySelector('.acal-more[aria-expanded="false"]'));
  });
  const got = id => AssignCalendar.state().pieces.find(p => p.id === id);
  const bars = id => Array.from(document.querySelectorAll('.acal-bar[data-aid="' + id + '"]'));

  it('Until End of Term with a term holding the due date ends on the term’s last day, drawn in full', () => {
    expect(got(T1).close).toBe(today + 3);
    expect(document.querySelector('.acal-bar[data-aid="' + T1 + '"] .is-fade')).toBeNull();
    expect(bars(T1)[0].getAttribute('aria-label')).toContain(
      'late work until the end of term, ' + window.AssignCalendarDraw.short(today + 3),
    );
  });

  it('Until End of Term with no term holding the due date reads as no last day, and fades', () => {
    expect(got(T2).close).toBe(Infinity);
    expect(L().isLong(got(T2))).toBe(true);
    expect(bars(T2)[0].getAttribute('aria-label')).toContain('late work, no last day');
  });

  it('selected, the long piece runs on as a track to its Until day with its handle; let go, the track goes', () => {
    const handle = () => document.querySelector('.acal-hdl-u[data-aid="' + LONG + '"]');
    const visible = () => bars(LONG).some(b => b.querySelector('.is-fade'));
    // In view, the Until day's week: next month's when it is not in this one.
    const inMonth = () => !!document.querySelector('.acal-day[data-day="' + iso(today + 11) + '"]');
    expect(handle()).toBeNull();
    click(bars(LONG)[0]);
    if (!inMonth()) click(document.querySelector('[data-acal="next"]'));
    expect(handle()).not.toBeNull();
    expect(handle().getAttribute('aria-label')).toContain('Until ' + window.AssignCalendarDraw.short(today + 11));
    expect(document.querySelector('.acal-track[data-aid="' + LONG + '"]')).not.toBeNull();
    // Escape lets go: the track and its Until handle are gone; the bar still fades.
    key(document.querySelector('.acal-bar[data-aid="' + LONG + '"]'), 'Escape');
    expect(handle()).toBeNull();
    expect(document.querySelector('.acal-track')).toBeNull();
    expect(AssignCalendarEdit.sel()).toBe(null);
    click(document.querySelector('[data-acal="today"]'));
    while (document.querySelector('.acal-more[aria-expanded="false"]'))
      click(document.querySelector('.acal-more[aria-expanded="false"]'));
    if (document.querySelector('.acal-day[data-day="' + iso(today + 2) + '"]')) expect(visible()).toBe(true);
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
