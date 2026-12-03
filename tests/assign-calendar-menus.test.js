/**
 * The Assignments calendar, slice B3 (docs/plans/assignments-calendar-plan.md, section B): a bar's menu
 * and what its items do, a day's menu, No School This Day and School Is On This Day, hiding pieces and the
 * foot's No Due Date and N Hidden, all with Undo, in Demo Mode. The menus' places in the window and the
 * drags are in e2e/assignments-calendar-menus.spec.js.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { U, seedClass, clearClass, click, key, openAssignments, closePages } from './helpers/pin-save-paths.js';

const L = () => window.AssignCalendarLayout;
const day = iso => L().dayOf(iso);
const CID = U(1);
const A1 = U(31);
const A2 = U(32);
const A3 = U(33);
const MOD = U(71);
const Q = U(41);
let wasDemo;
let t;
const iso = n => L().isoOf(n);
// A Wednesday at least a week from now, so the next school day is Thursday.
let wed;

function seed() {
  localStorage.setItem('fv-build-assignCalendar', '1');
  t = day(courseToday(CID));
  wed = t + 7 + ((3 - L().weekday(t) + 7) % 7);
  seedClass(CID, {
    students: [{ id: U(11), firstName: 'Ava', lastName: 'Adams' }],
    learningMaps: {
      subjects: [],
      sections: [{ id: U(51), name: 'Question', tags: [{ id: Q, label: 'Question', text: 'Ask' }] }],
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    },
    modules: [{ id: MOD, name: 'Chemistry', color: '#8b5cf6', sortOrder: 0 }],
    assessments: [
      { id: A1, title: 'Density Lab', tagIds: [Q], date: iso(wed - 2), dueDate: iso(wed) },
      { id: A2, title: 'Unit Quiz', tagIds: [Q], date: iso(wed - 1), dueDate: iso(wed) },
      { id: A3, title: 'Reading Log', tagIds: [Q], date: iso(t) },
    ],
    courseConfigs: { student_page_enabled: true },
  });
  saveDemoStudentWork(CID, {
    course: { send_work: true },
    assessments: [{ id: A1, students_send: 'photos', after_due: 'until', accept_until: iso(wed + 2) }],
    submissions: [],
  });
}
const settled = () => vi.waitFor(() => expect(document.querySelector('.atb-more-wrap')).not.toBeNull());
const piece = aid => getAssessments(CID).find(a => a.id === aid);
const items = () =>
  Array.from(
    document.querySelectorAll(
      '.acal-ctx .acal-menu > .assess-menu-item, .acal-ctx .acal-menu > .acal-sub > .assess-menu-item',
    ),
  ).map(b => b.querySelector('span').textContent);
// The line naming the change: beside Undo, or, while a bar is selected, the Undo icon's title.
const line = () =>
  document.querySelector('.acal-said')?.textContent || document.querySelector('.acal-undo[title]')?.title || '';
const undo = () => click(document.querySelector('[data-acal="undo"]'));
const menuFor = aid => AssignCalendarActions.barMenu(aid, 100, 100);
const pick = m => click(document.querySelector('.acal-ctx [data-acal-m="' + m + '"]'));

beforeEach(async () => {
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
  localStorage.clear();
  AssignCalendar.setOn(false);
  openAssignments(seed, CID);
  await settled();
  // linkedom draws nothing: every element has a box, as CardMenu asks (getClientRects).
  let proto = Object.getPrototypeOf(document.createElement('button'));
  while (proto && !Object.prototype.hasOwnProperty.call(proto, 'getBoundingClientRect'))
    proto = Object.getPrototypeOf(proto);
  if (proto && !proto.getClientRects) proto.getClientRects = () => [{}];
  click(document.querySelector('.assess-toolbar [data-aview="calendar"]'));
  // The month that holds the Wednesday.
  while (!document.querySelector('.acal-day[data-day="' + iso(wed) + '"]:not(.is-out)'))
    click(document.querySelector('[data-acal="next"]'));
});
afterEach(() => {
  closePages();
  clearClass(CID);
  localStorage.clear();
  AssignCalendar.setOn(false);
  window.isDemoMode = wasDemo;
});

describe('a bar’s menu', () => {
  it('has the plan’s rows with icons, leaves out what does not apply, and names the due dates it gives', () => {
    menuFor(A1);
    expect(items()).toEqual([
      'Open',
      'Duplicate',
      'Late Work',
      'Module',
      '1 Week Later',
      '1 Week Earlier',
      'Remove Due Date',
      'Hide From Calendar',
      'Delete…',
    ]);
    const rows = Array.from(document.querySelectorAll('.acal-ctx .assess-menu-item'));
    expect(
      rows.every(
        b => b.firstElementChild.tagName.toLowerCase() === 'svg' || b.firstElementChild.classList.contains('acal-sw'),
      ),
    ).toBe(true);
    expect(document.querySelector('.acal-ctx [data-acal-m="later"] .acal-menu-val').textContent).toBe(
      'Due ' + AssignCalendarEdit.day(wed + 7),
    );
    expect(document.querySelector('.acal-menu-days').textContent).toBe(
      AssignCalendarDraw.short(wed - 2) +
        ' to ' +
        AssignCalendarDraw.short(wed) +
        ', late until ' +
        AssignCalendarDraw.short(wed + 2),
    );
    // The Until choice names its day.
    expect(document.querySelector('.acal-ctx [data-acal-m="late"][data-v="until"]').textContent).toBe(
      'Until ' + formatShortDate(iso(wed + 2), courseToday(CID)),
    );
    // An undated piece: no week moves, no Remove Due Date; no Late Work where it takes nothing.
    menuFor(A3);
    expect(items()).toEqual(['Open', 'Duplicate', 'Module', 'Hide From Calendar', 'Delete…']);
  });

  it('1 Week Later, Remove Due Date and Module each save, name the change, and Undo puts it back', () => {
    menuFor(A2);
    pick('later');
    expect(piece(A2).dueDate).toBe(iso(wed + 7));
    expect(line()).toBe('Moved “Unit Quiz” to ' + AssignCalendarEdit.day(wed + 6) + '.');
    undo();
    expect(piece(A2).dueDate).toBe(iso(wed));
    menuFor(A2);
    pick('nodue');
    expect(piece(A2).dueDate).toBeFalsy();
    // Still on the calendar, as an open bar.
    expect(document.querySelector('.acal-bar[data-aid="' + A2 + '"]')).not.toBeNull();
    undo();
    expect(piece(A2).dueDate).toBe(iso(wed));
    menuFor(A2);
    click(document.querySelector('.acal-ctx [data-acal-m="module"][data-v="' + MOD + '"]'));
    expect(piece(A2).moduleId).toBe(MOD);
    expect(line()).toBe('Moved “Unit Quiz” to Chemistry.');
    undo();
    expect(piece(A2).moduleId).toBeFalsy();
  });

  it('Late Work from the menu, and Reopen, Marked Late only while it is closed', () => {
    menuFor(A1);
    click(document.querySelector('.acal-ctx [data-acal-m="late"][data-v="stop"]'));
    expect(getAssessmentStudentWork(CID, A1).after_due).toBe('stop');
    menuFor(A1);
    expect(document.querySelector('.acal-ctx [data-acal-m="reopen"]')).toBeNull();
    // Due two days ago with No: closed now. Reopen, Marked Late is first, and makes it Yes, Marked Late.
    saveAssessments(
      CID,
      getAssessments(CID).map(a => (a.id === A1 ? { ...a, date: iso(t - 5), dueDate: iso(t - 2) } : a)),
    );
    AssignCalendarEvents.redraw();
    menuFor(A1);
    expect(items()[0]).toBe('Reopen, Marked Late');
    pick('reopen');
    expect(getAssessmentStudentWork(CID, A1).after_due).toBe('keep');
    expect(line()).toBe('Set Late Work for “Density Lab” to Yes, Marked Late.');
  });

  it('Shift+F10 or the menu key on a focused bar opens it; Escape gives the keyboard back to the bar', () => {
    const bar = document.querySelector('.acal-bar[data-aid="' + A2 + '"]');
    key(bar, 'F10', { shiftKey: true });
    expect(document.querySelector('.acal-ctx .acal-menu:not([hidden])')).not.toBeNull();
    AssignCalendarMenu.close();
    key(document.querySelector('.acal-bar[data-aid="' + A2 + '"]'), 'ContextMenu');
    expect(document.querySelector('.acal-ctx .acal-menu:not([hidden])')).not.toBeNull();
  });
});

describe('hiding', () => {
  it('Hide From Calendar, then N Hidden’s Show and Show All, with Undo; remembered for the class', () => {
    menuFor(A2);
    pick('hide');
    expect(document.querySelector('.acal-bar[data-aid="' + A2 + '"]')).toBeNull();
    expect(JSON.parse(localStorage.getItem('gb-assign-cal-hidden-pieces-' + CID))).toEqual([A2]);
    expect(document.querySelector('.acal-hidden').textContent).toBe('1 Hidden');
    click(document.querySelector('.acal-hidden-menu [data-acal-m="show"]'));
    expect(document.querySelector('.acal-bar[data-aid="' + A2 + '"]')).not.toBeNull();
    undo();
    expect(document.querySelector('.acal-bar[data-aid="' + A2 + '"]')).toBeNull();
    click(document.querySelector('.acal-hidden-menu [data-acal-m="showall"]'));
    expect(document.querySelector('.acal-hidden')).toBeNull();
  });

  it('the foot’s No Due Date hides and shows every piece with no due date, with Undo', () => {
    const btn = () => document.querySelector('[data-acal="undated"]');
    expect(btn().textContent).toBe('No Due Date');
    expect(btn().getAttribute('aria-pressed')).toBe('true');
    click(btn());
    expect(document.querySelector('.acal-bar[data-aid="' + A3 + '"]')).toBeNull();
    expect(btn().getAttribute('aria-pressed')).toBe('false');
    undo();
    expect(document.querySelector('.acal-bar[data-aid="' + A3 + '"]')).not.toBeNull();
  });
});

describe('No School', () => {
  const num = n => document.querySelector('.acal-day[data-day="' + iso(n) + '"] button.acal-n');

  it('No School This Day moves what was due that day to the next school day; School Is On moves it back', () => {
    click(num(wed));
    expect(Array.from(document.querySelectorAll('.acal-ctx .assess-menu-item')).map(b => b.textContent)).toEqual([
      'No School This Day',
      'New Assessment on This Day',
    ]);
    pick('noschool');
    expect(piece(A1).dueDate).toBe(iso(wed + 1));
    expect(piece(A2).dueDate).toBe(iso(wed + 1));
    expect(document.querySelector('.acal-day[data-day="' + iso(wed) + '"]').classList.contains('is-off')).toBe(true);
    expect(document.querySelector('.acal-day[data-day="' + iso(wed) + '"] .acal-off').textContent).toBe('No School');
    expect(line()).toBe(
      'No School on ' + AssignCalendarEdit.day(wed) + ': 2 Due Dates Moved to ' + AssignCalendarEdit.day(wed + 1) + '.',
    );
    // One of them changed since: School Is On leaves it alone.
    saveAssessments(
      CID,
      getAssessments(CID).map(a => (a.id === A2 ? { ...a, dueDate: iso(wed + 3) } : a)),
    );
    AssignCalendarEvents.redraw();
    click(num(wed));
    expect(document.querySelector('.acal-ctx [data-acal-m="school"]').textContent).toBe('School Is On This Day');
    pick('school');
    expect(piece(A1).dueDate).toBe(iso(wed));
    expect(piece(A2).dueDate).toBe(iso(wed + 3));
    expect(line()).toBe('1 Due Date Moved Back.');
    expect(document.querySelector('.acal-day[data-day="' + iso(wed) + '"]').classList.contains('is-off')).toBe(false);
    undo();
    expect(piece(A1).dueDate).toBe(iso(wed + 1));
    expect(document.querySelector('.acal-day[data-day="' + iso(wed) + '"]').classList.contains('is-off')).toBe(true);
  });

  it('the next school day skips the weekend and other No School days', () => {
    const fri = wed + 2;
    const off = { [String(fri + 3)]: [] };
    expect(AssignCalendarDays.nextSchoolDay(fri, off)).toBe(fri + 4);
    expect(AssignCalendarDays.nextSchoolDay(fri, {})).toBe(fri + 3);
  });
});
