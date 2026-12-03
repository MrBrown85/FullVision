/**
 * The Assignments calendar, slice B2 (docs/plans/assignments-calendar-plan.md, section B): what a drag,
 * an arrow key or a typed date does (teacher/assign-calendar-rules.js), and selecting, the selection bar,
 * Late Work, the keyboard and Undo on the page in Demo Mode. The order the server gets the writes is in
 * tests/assign-calendar-save-order.test.js; the drags themselves in e2e/assignments-calendar-edit.spec.js.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { U, seedClass, clearClass, click, fire, key, openAssignments, closePages } from './helpers/pin-save-paths.js';

const L = () => window.AssignCalendarLayout;
const R = () => window.AssignCalendarRules;
const day = iso => L().dayOf(iso);
const P = (a, d, late, until, close) => ({
  a: day(a),
  d: d ? day(d) : null,
  late,
  until: until ? day(until) : null,
  close: close === undefined ? (until ? day(until) : null) : close,
});
const iso = p => ({
  a: L().isoOf(p.a),
  d: p.d == null ? null : L().isoOf(p.d),
  late: p.late,
  until: p.until == null ? null : L().isoOf(p.until),
});

describe('the rules a change follows', () => {
  const until = P('2026-12-01', '2026-12-04', 'until', '2026-12-08');

  it('the middle of a bar moves every date together', () => {
    expect(iso(R().apply(until, 'move', 3))).toEqual({
      a: '2026-12-04',
      d: '2026-12-07',
      late: 'until',
      until: '2026-12-11',
    });
  });

  it('Assigned never goes past Due; Due never before Assigned', () => {
    expect(iso(R().apply(until, 'a', 9)).a).toBe('2026-12-04');
    expect(iso(R().apply(until, 'd', -9)).d).toBe('2026-12-01');
  });

  it('Due moved past the Until day makes Late Work Yes, Marked Late', () => {
    expect(iso(R().apply(until, 'd', 5))).toEqual({ a: '2026-12-01', d: '2026-12-09', late: 'keep', until: null });
    // Onto the Until day it stays Until.
    expect(iso(R().apply(until, 'd', 4)).late).toBe('until');
  });

  it('Until moved back onto Due makes Late Work No, and never goes before Due', () => {
    expect(iso(R().apply(until, 'u', -4))).toEqual({ a: '2026-12-01', d: '2026-12-04', late: 'stop', until: null });
    expect(iso(R().apply(until, 'u', -9)).late).toBe('stop');
    expect(iso(R().apply(until, 'u', 2)).until).toBe('2026-12-10');
  });

  it('Until End of Term: its Until handle makes a plain Until day; its due date moves keep it', () => {
    const term = P('2026-12-01', '2026-12-04', 'term', null, day('2027-01-29'));
    expect(iso(R().apply(term, 'u', -7))).toEqual({
      a: '2026-12-01',
      d: '2026-12-04',
      late: 'until',
      until: '2027-01-22',
    });
    expect(iso(R().apply(term, 'd', 3)).late).toBe('term');
    expect(iso(R().apply(term, 'move', 7)).late).toBe('term');
  });

  it('the open end of a bar with no due date sets one', () => {
    const open = P('2026-12-01', null, 'keep', null);
    expect(iso(R().apply(open, 'setdue', 3)).d).toBe('2026-12-04');
    expect(iso(R().apply(open, 'setdue', -2)).d).toBe('2026-12-01');
    expect(iso(R().apply(open, 'd', 2)).d).toBe(null);
  });

  it('names each change for the line, and the pointer’s label', () => {
    const d = n => L().isoOf(n);
    expect(R().words('Lab', 'd', R().apply(until, 'd', 5), d, until)).toBe(
      'Set Due for “Lab” to 2026-12-09; Late Work is Yes, Marked Late.',
    );
    expect(R().words('Lab', 'u', R().apply(until, 'u', -4), d, until)).toBe('Set Late Work for “Lab” to No.');
    expect(R().words('Lab', 'move', R().apply(until, 'move', 1), d, until)).toBe('Moved “Lab” to 2026-12-02.');
    expect(R().tag('d', R().apply(until, 'd', 1), d)).toBe('Due 2026-12-05');
  });
});

/* ── On the page ─────────────────────────────────────────── */
const CID = U(1);
const A1 = U(31);
const A2 = U(32);
const Q = U(41);
let wasDemo;
let today;
const isoN = n => L().isoOf(n);

function seed() {
  localStorage.setItem('fv-build-assignCalendar', '1');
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
    assessments: [
      { id: A1, title: 'Density Lab', tagIds: [Q], date: isoN(today), dueDate: isoN(today + 2) },
      { id: A2, title: 'Reading Log', tagIds: [Q], date: isoN(today) },
    ],
    courseConfigs: { student_page_enabled: true },
  });
  saveDemoStudentWork(CID, {
    course: { send_work: true },
    assessments: [{ id: A1, students_send: 'photos', after_due: 'until', accept_until: isoN(today + 4) }],
    submissions: [],
  });
}
const settled = () => vi.waitFor(() => expect(document.querySelector('.atb-more-wrap')).not.toBeNull());
const bar = aid => document.querySelector('.acal-bar[data-aid="' + aid + '"]');
const piece = aid => getAssessments(CID).find(a => a.id === aid);
const work = aid => getAssessmentStudentWork(CID, aid);
/* The line naming the change Undo will undo: beside Undo with nothing selected; while a bar is
   selected its fields take the room, and the line is the Undo icon's title. */
const line = () =>
  document.querySelector('.acal-said')?.textContent || document.querySelector('.acal-undo[title]')?.title || '';

beforeEach(async () => {
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
  localStorage.clear();
  AssignList.setView(false);
  AssignCalendar.setOn(false);
  openAssignments(seed, CID);
  await settled();
  click(document.querySelector('.assess-toolbar [data-aview="calendar"]'));
});
afterEach(() => {
  closePages();
  clearClass(CID);
  localStorage.clear();
  AssignCalendar.setOn(false);
  window.isDemoMode = wasDemo;
});

describe('selecting', () => {
  it('a click selects a bar: outlined, its handles, and its fields in the month’s bar; Escape lets go', () => {
    // Nothing selected: no fields, and nothing kept for them.
    expect(document.querySelector('.acal-selbar')).toBeNull();
    expect(document.querySelector('.acal-top').classList.contains('is-sel')).toBe(false);
    click(bar(A1));
    expect(bar(A1).getAttribute('aria-pressed')).toBe('true');
    expect(bar(A1).closest('.acal-piece').classList.contains('is-sel')).toBe(true);
    // In the month's bar, after Today, before the grid.
    const sb = document.querySelector('.acal-top.is-sel > .acal-selbar');
    expect(sb.previousElementSibling.dataset.acal).toBe('today');
    expect(sb.getAttribute('role')).toBe('group');
    expect(sb.querySelector('.acal-sel-title').textContent).toBe('Density Lab');
    expect(sb.querySelector('[data-acal-day="a"]').value).toBe(isoN(today));
    expect(sb.querySelector('[data-acal-day="d"]').value).toBe(isoN(today + 2));
    // Until's day is in the field beside it; the button's name says it in full.
    expect(sb.querySelector('.acal-sel-late').textContent).toBe('Until');
    expect(sb.querySelector('.acal-sel-late').getAttribute('aria-label')).toContain(
      AssignCalendarEdit.day(today + 4).replace(/^\w+, /, ''),
    );
    expect(sb.querySelector('[data-acal-day="u"]').value).toBe(isoN(today + 4));
    expect(sb.querySelector('[data-acal-open]').textContent).toBe('Open');
    expect(sb.querySelector('[data-acal-open] svg')).not.toBeNull();
    const kinds = Array.from(document.querySelectorAll('.acal-hdl')).map(h => h.dataset.acalHdl);
    expect(kinds).toEqual(expect.arrayContaining(['a', 'd', 'u']));
    key(bar(A1), 'Escape');
    expect(document.querySelector('.acal-selbar')).toBeNull();
    expect(document.querySelector('.acal-top').classList.contains('is-sel')).toBe(false);
    expect(document.querySelectorAll('.acal-hdl').length).toBe(0);
    // Focus is back on the bar.
    expect(document.activeElement).toBe(bar(A1));
  });

  it('selected, Undo is an icon named Undo with the line as its title; let go, the line and Undo show again', () => {
    click(bar(A1));
    key(document.querySelector('.acal-hdl[data-acal-hdl="d"]'), 'ArrowRight');
    const words = 'Set Due for “Density Lab” to ' + AssignCalendarEdit.day(today + 3) + '.';
    expect(document.querySelector('.acal-said')).toBeNull();
    const undo = document.querySelector('.acal-top > .acal-undo');
    expect(undo.getAttribute('aria-label')).toBe('Undo');
    expect(undo.title).toBe(words);
    expect(undo.textContent).toBe('');
    expect(undo.querySelector('svg')).not.toBeNull();
    // Before the fields, after Today.
    expect(undo.previousElementSibling.dataset.acal).toBe('today');
    expect(undo.nextElementSibling.classList.contains('acal-selbar')).toBe(true);
    key(bar(A1), 'Escape');
    expect(document.querySelector('.acal-said').textContent).toBe(words);
    expect(document.querySelector('.acal-top > .acal-undo').textContent).toBe('Undo');
    click(bar(A1));
    click(document.querySelector('.acal-top > .acal-undo'));
    expect(piece(A1).dueDate).toBe(isoN(today + 2));
    expect(document.querySelector('.acal-undo')).toBeNull();
    // Still selected.
    expect(document.querySelector('.acal-selbar')).not.toBeNull();
  });

  it('a click on an empty day lets go', () => {
    click(bar(A1));
    click(document.querySelector('.acal-day'));
    expect(document.querySelector('.acal-piece.is-sel')).toBeNull();
  });

  it('Late Work’s menu has its icons and words from shared/late-work.js; an undated piece has no Late Work', () => {
    click(bar(A1));
    const items = Array.from(document.querySelectorAll('.acal-sel-menu [data-acal-late]'));
    // Those shared/late-work.js offers: no Until End of Term while no term holds the due date.
    expect(items.map(i => i.dataset.acalLate)).toEqual(['keep', 'until', 'stop']);
    saveCourseConfig(CID, {
      ...getCourseConfig(CID),
      reportingTerms: [{ ordinal: 1, label: 'Term 1', starts_on: isoN(today - 30), ends_on: isoN(today + 30) }],
    });
    AssignCalendarEvents.redraw();
    const offered = Array.from(document.querySelectorAll('.acal-sel-menu [data-acal-late]'));
    expect(offered.map(i => i.dataset.acalLate)).toEqual(['keep', 'term', 'until', 'stop']);
    expect(offered[1].textContent).toBe('Until End of Term');
    expect(items.every(i => i.firstElementChild.tagName.toLowerCase() === 'svg')).toBe(true);
    click(bar(A2));
    expect(document.querySelector('.acal-sel-late')).toBeNull();
  });
});

describe('changing a piece, and Undo', () => {
  it('a typed due date saves, the line names it, and Undo puts it back', () => {
    click(bar(A1));
    const due = document.querySelector('[data-acal-day="d"]');
    due.value = isoN(today + 3);
    fire(due, 'change');
    expect(piece(A1).dueDate).toBe(isoN(today + 3));
    expect(line()).toBe('Set Due for “Density Lab” to ' + AssignCalendarEdit.day(today + 3) + '.');
    click(document.querySelector('[data-acal="undo"]'));
    expect(piece(A1).dueDate).toBe(isoN(today + 2));
    expect(line()).toBe('');
  });

  it('a due date typed past the Until day makes Late Work Yes, Marked Late; Undo puts the Until day back', () => {
    click(bar(A1));
    const due = document.querySelector('[data-acal-day="d"]');
    due.value = isoN(today + 6);
    fire(due, 'change');
    expect(work(A1).after_due).toBe('keep');
    click(document.querySelector('[data-acal="undo"]'));
    expect(work(A1).after_due).toBe('until');
    expect(work(A1).accept_until).toBe(isoN(today + 4));
  });

  it('Left and Right on a focused handle move its day; Ctrl+Z steps back one change at a time', () => {
    click(bar(A1));
    const due = () => document.querySelector('.acal-hdl[data-acal-hdl="d"]');
    key(due(), 'ArrowRight');
    key(due(), 'ArrowRight');
    expect(piece(A1).dueDate).toBe(isoN(today + 4));
    expect(line()).toBe('Set Due for “Density Lab” to ' + AssignCalendarEdit.day(today + 4) + '.');
    key(document.body, 'z', { ctrlKey: true });
    expect(piece(A1).dueDate).toBe(isoN(today + 3));
    expect(line()).toBe('Set Due for “Density Lab” to ' + AssignCalendarEdit.day(today + 3) + '.');
    key(document.body, 'z', { metaKey: true });
    expect(piece(A1).dueDate).toBe(isoN(today + 2));
    expect(line()).toBe('');
  });

  it('after Undo focus stays on Undo while there is more to undo, else goes to the bar it changed', () => {
    click(bar(A1));
    key(document.querySelector('.acal-hdl[data-acal-hdl="d"]'), 'ArrowRight');
    key(document.querySelector('.acal-hdl[data-acal-hdl="d"]'), 'ArrowRight');
    click(document.querySelector('[data-acal="undo"]'));
    expect(document.activeElement).toBe(document.querySelector('.acal-top > .acal-undo'));
    click(document.querySelector('[data-acal="undo"]'));
    expect(document.querySelector('.acal-undo')).toBeNull();
    expect(document.activeElement).toBe(bar(A1));
    // Cmd/Ctrl+Z the same, with nothing selected.
    key(bar(A1), 'Escape');
    click(bar(A1));
    key(document.querySelector('.acal-hdl[data-acal-hdl="d"]'), 'ArrowRight');
    key(bar(A1), 'Escape');
    key(document.body, 'z', { metaKey: true });
    expect(piece(A1).dueDate).toBe(isoN(today + 2));
    expect(document.activeElement).toBe(bar(A1));
  });

  it('the selected title carries its whole name as its title', () => {
    click(bar(A1));
    expect(document.querySelector('.acal-sel-title').getAttribute('title')).toBe('Density Lab');
  });

  it('Late Work picked from the menu: No, then Until a Day with its day typed; Undo steps back', () => {
    click(bar(A1));
    click(document.querySelector('[data-acal-late="stop"]'));
    expect(work(A1).after_due).toBe('stop');
    expect(line()).toBe('Set Late Work for “Density Lab” to No.');
    click(document.querySelector('[data-acal-late="until"]'));
    const u = document.querySelector('[data-acal-day="u"]');
    expect(u.value).toBe('');
    u.value = isoN(today + 5);
    fire(u, 'change');
    expect(work(A1).after_due).toBe('until');
    expect(work(A1).accept_until).toBe(isoN(today + 5));
    click(document.querySelector('[data-acal="undo"]'));
    expect(work(A1).after_due).toBe('stop');
    click(document.querySelector('[data-acal="undo"]'));
    expect(work(A1).accept_until).toBe(isoN(today + 4));
  });

  it('the open end of an undated bar sets a due date', () => {
    click(bar(A2));
    const due = document.querySelector('[data-acal-day="d"]');
    due.value = isoN(today + 1);
    fire(due, 'change');
    expect(piece(A2).dueDate).toBe(isoN(today + 1));
  });
});

describe('a move that can change a grade', () => {
  it('asks first, naming the piece; Cancel changes nothing, the button moves it', () => {
    saveCourseConfig(CID, {
      ...getCourseConfig(CID),
      reportingTerms: [
        { ordinal: 1, label: 'Term 1', starts_on: isoN(today - 60), ends_on: isoN(today + 1) },
        { ordinal: 2, label: 'Term 2', starts_on: isoN(today + 2), ends_on: isoN(today + 120) },
      ],
    });
    const was = globalThis.showConfirm;
    const asked = [];
    globalThis.showConfirm = (title, message, ok, style, go) => asked.push({ title, message, ok, go });
    try {
      const p = AssignCalendar.pieces(CID, getAssessments(CID)).find(x => x.id === A1);
      AssignCalendarEdit.change(CID, p, 'move', 7, () => {});
      expect(asked.length).toBe(1);
      expect(asked[0].message).toContain('“Density Lab”');
      expect(asked[0].ok).toBe('Move It');
      expect(piece(A1).date).toBe(isoN(today));
      asked[0].go();
      expect(piece(A1).date).toBe(isoN(today + 7));
      // A due date alone moves no grade: nothing is asked.
      const q = AssignCalendar.pieces(CID, getAssessments(CID)).find(x => x.id === A1);
      AssignCalendarEdit.change(CID, q, 'd', 1, () => {});
      expect(asked.length).toBe(1);
    } finally {
      globalThis.showConfirm = was;
    }
  });
});
