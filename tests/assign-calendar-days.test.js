/**
 * No School This Day and School Is On This Day (teacher/assign-calendar-days.js; plan section B), in Demo
 * Mode: an Until day on the day, Until End of Term, a class without student work (and Undo putting its
 * stored Until day back), two and three No School days in a row taken off in every order, and a corrupted
 * stored entry. Also the B2 rules the review asked tests for: Undo cleared on going back to Assess, on going
 * to Bulk Edit and on opening again, and Cmd/Ctrl+Z waiting under a dialog.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { U, seedClass, clearClass, click, key, openAssignments, closePages } from './helpers/pin-save-paths.js';

const L = () => window.AssignCalendarLayout;
const day = iso => L().dayOf(iso);
const iso = n => L().isoOf(n);
const CID = U(1);
const A1 = U(31); // due Monday, Late Work until Monday
const A2 = U(32); // due Monday, Until End of Term
const Q = U(41);
let wasDemo;
let mon;
let work = true;

function seed() {
  localStorage.setItem('fv-build-assignCalendar', '1');
  const t = day(courseToday(CID));
  mon = t + 7 + ((1 - L().weekday(t) + 7) % 7);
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
      { id: A1, title: 'Density Lab', tagIds: [Q], date: iso(mon - 3), dueDate: iso(mon) },
      { id: A2, title: 'Unit Quiz', tagIds: [Q], date: iso(mon - 3), dueDate: iso(mon) },
    ],
    courseConfigs: {
      student_page_enabled: true,
      reportingTerms: [{ ordinal: 1, label: 'Term 1', starts_on: iso(mon - 60), ends_on: iso(mon + 40) }],
    },
  });
  saveDemoStudentWork(CID, {
    course: { send_work: work },
    assessments: [
      { id: A1, students_send: 'photos', after_due: 'until', accept_until: iso(mon) },
      { id: A2, students_send: 'photos', after_due: 'term' },
    ],
    submissions: [],
  });
}
const settled = () => vi.waitFor(() => expect(document.querySelector('.atb-more-wrap')).not.toBeNull());
const due = aid => getAssessments(CID).find(a => a.id === aid).dueDate;
const late = aid => getAssessmentStudentWork(CID, aid, true);
const off = n => AssignCalendarDays.markOff(CID, n);
const on = n => AssignCalendarDays.markOn(CID, n);
const draw = () => AssignCalendarEvents.redraw();

async function open() {
  openAssignments(seed, CID);
  await settled();
  click(document.querySelector('.assess-toolbar [data-aview="calendar"]'));
}
beforeEach(() => {
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
  localStorage.clear();
  AssignCalendar.setOn(false);
  work = true;
});
afterEach(() => {
  closePages();
  clearClass(CID);
  localStorage.clear();
  AssignCalendar.setOn(false);
  window.isDemoMode = wasDemo;
});

describe('what a No School day moves', () => {
  it('an Until day on the day moves with the due date; Until End of Term keeps its setting', async () => {
    await open();
    off(mon);
    expect(due(A1)).toBe(iso(mon + 1));
    expect(late(A1)).toMatchObject({ after_due: 'until', accept_until: iso(mon + 1) });
    expect(due(A2)).toBe(iso(mon + 1));
    expect(late(A2).after_due).toBe('term');
    AssignCalendarEdit.undo();
    expect(due(A1)).toBe(iso(mon));
    expect(late(A1)).toMatchObject({ after_due: 'until', accept_until: iso(mon) });
  });

  it('a class without student work: its stored Until day turns to Yes, Marked Late as the server does, and Undo puts it back', async () => {
    work = false;
    await open();
    off(mon);
    expect(due(A1)).toBe(iso(mon + 1));
    expect(late(A1).after_due).toBe('keep');
    AssignCalendarEdit.undo();
    expect(due(A1)).toBe(iso(mon));
    expect(late(A1)).toMatchObject({ after_due: 'until', accept_until: iso(mon) });
  });

  it('a corrupted stored day counts as nothing', async () => {
    await open();
    localStorage.setItem('gb-assign-cal-noschool-' + CID, JSON.stringify({ [String(mon)]: 'junk', x: { aid: 1 } }));
    expect(() => on(mon)).not.toThrow();
    expect(due(A1)).toBe(iso(mon));
  });
});

/* Two No School days in a row, Monday and Tuesday: whatever the order they are marked and taken off, the
   piece ends on Monday. */
describe('days in a row', () => {
  const orders = [
    ['mark Mon, Tue; off Mon, Tue', [0, 1], [0, 1]],
    ['mark Mon, Tue; off Tue, Mon', [0, 1], [1, 0]],
    ['mark Tue, Mon; off Mon, Tue', [1, 0], [0, 1]],
    ['mark Tue, Mon; off Tue, Mon', [1, 0], [1, 0]],
  ];
  for (const [name, marks, offs] of orders)
    it(name, async () => {
      await open();
      marks.forEach(i => {
        off(mon + i);
        draw();
      });
      expect(due(A1)).toBe(iso(mon + 2));
      offs.forEach(i => {
        on(mon + i);
        draw();
      });
      expect(due(A1)).toBe(iso(mon));
      expect(late(A1)).toMatchObject({ after_due: 'until', accept_until: iso(mon) });
      expect(AssignCalendarKeep.noSchool(CID)).toEqual({});
    });

  it('three days marked in order, the first taken off: back to Monday, and the others forget it', async () => {
    await open();
    [0, 1, 2].forEach(i => off(mon + i));
    expect(due(A1)).toBe(iso(mon + 3));
    on(mon);
    expect(due(A1)).toBe(iso(mon));
    on(mon + 1);
    on(mon + 2);
    expect(due(A1)).toBe(iso(mon));
    // Undo steps back: Wed and Tue on again change nothing; Monday off again puts it on Thursday.
    AssignCalendarEdit.undo();
    AssignCalendarEdit.undo();
    AssignCalendarEdit.undo();
    expect(due(A1)).toBe(iso(mon + 3));
  });
});

describe('Undo for this visit only', () => {
  it('going back to Assess and opening again clear it', async () => {
    await open();
    off(mon);
    draw();
    expect(AssignCalendarEdit.history()).toBe(1);
    click(document.querySelector('.assess-toolbar [data-aview="assess"]'));
    expect(AssignCalendarEdit.history()).toBe(0);
    click(document.querySelector('.assess-toolbar [data-aview="calendar"]'));
    expect(AssignCalendarEdit.history()).toBe(0);
  });

  it('going to Bulk Edit clears it too', async () => {
    await open();
    off(mon);
    draw();
    expect(AssignCalendarEdit.history()).toBe(1);
    click(document.querySelector('.assess-toolbar [data-aview="bulk"]'));
    expect(AssignCalendarEdit.history()).toBe(0);
  });

  it('Cmd/Ctrl+Z waits while a dialog is open', async () => {
    await open();
    off(mon);
    draw();
    const dialog = document.createElement('div');
    dialog.className = 'confirm-overlay';
    document.body.appendChild(dialog);
    key(document.body, 'z', { ctrlKey: true });
    expect(due(A1)).toBe(iso(mon + 1));
    dialog.remove();
    key(document.body, 'z', { ctrlKey: true });
    expect(due(A1)).toBe(iso(mon));
  });
});
