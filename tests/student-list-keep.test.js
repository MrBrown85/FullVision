/**
 * A view that takes the student list's room (the Assignments calendar, Bulk Edit: data-hides-student-list;
 * teacher/student-list-keep.js). In such a view the toolbar's class picker always shows, whatever the saved
 * sidebar preference (teacher/assignments.css), and the app's sidebar button is dimmed and does nothing: it
 * is aria-disabled, kept in its place, named "The Student List Is Hidden Here", and ui.js does not toggle
 * through it. Leaving the view gives it back, and the list follows the preference again. Switching class in
 * the calendar keeps the month. The press itself and the picker on screen are in
 * e2e/assignments-class-picker.spec.js.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { U, seedClass, clearClass, click, openAssignments, closePages } from './helpers/pin-save-paths.js';

const CID = U(1);
const CID2 = U(2);
const HERE = 'The Student List Is Hidden Here';
let wasDemo;

function seed() {
  seedClass(CID, {
    students: [{ id: U(11), firstName: 'Ava', lastName: 'Adams' }],
    assessments: [{ id: U(31), title: 'Density Lab', tagIds: [], date: courseToday(CID) }],
  });
}
const settled = () => vi.waitFor(() => expect(document.querySelector('.atb-more-wrap')).not.toBeNull());
const button = () => document.querySelector('[data-action="toggleSidebar"]');
const layout = () => document.getElementById('page-layout');

function dock() {
  const btn = document.createElement('button');
  btn.className = 'tb-btn';
  btn.setAttribute('data-action', 'toggleSidebar');
  btn.setAttribute('title', 'Toggle Sidebar');
  btn.setAttribute('aria-label', 'Toggle Sidebar');
  document.body.insertBefore(btn, document.body.firstChild);
}

/* What ui.js's click handler does with the button: toggle unless a view holds the list. */
const ui = appSource(new URL('../teacher/ui.js', import.meta.url));
const css = readFileSync(new URL('../teacher/assignments.css', import.meta.url), 'utf-8');

beforeEach(async () => {
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
  localStorage.clear();
  AssignList.setView(false);
  AssignCalendar.setOn(false);
  openAssignments(seed, CID);
  await settled();
  dock();
  StudentListKeep.sync();
});
afterEach(() => {
  closePages();
  clearClass(CID);
  clearClass(CID2);
  localStorage.clear();
  AssignList.setView(false);
  AssignCalendar.setOn(false);
  window.isDemoMode = wasDemo;
});

describe('the class picker', () => {
  it('is hidden beside the student list only outside a view that takes the list’s room', () => {
    const rule = css.match(/^([^{}\n]*\.assess-course-select)\s*\{\s*display:\s*none;/m);
    expect(rule).not.toBeNull();
    expect(rule[1]).toBe(
      '.page-layout:not(.sidebar-hidden):not(:has([data-hides-student-list])) .assess-course-select',
    );
    // No other rule hides it for the saved preference.
    expect(css.match(/assess-course-select\s*\{/g)).toHaveLength(1);
  });

  it('is drawn in the calendar and in Bulk Edit', () => {
    click(document.querySelector('.assess-toolbar [data-aview="calendar"]'));
    expect(document.querySelector('.acal-page[data-hides-student-list]')).not.toBeNull();
    expect(document.querySelector('.assess-toolbar .assess-course-select')).not.toBeNull();
    click(document.querySelector('.assess-toolbar [data-aview="assess"]'));
    click(document.querySelector('.assess-toolbar [data-aview="bulk"]'));
    expect(document.querySelector('.alv-page[data-hides-student-list]')).not.toBeNull();
    expect(document.querySelector('.assess-toolbar .assess-course-select')).not.toBeNull();
  });
});

describe('the sidebar button', () => {
  it('only toggles where no view holds the list', () => {
    expect(ui).toContain('if (!(window.StudentListKeep && StudentListKeep.held())) toggleSidebar();');
  });

  for (const pref of ['true', 'false']) {
    describe(`with the list saved as ${pref === 'true' ? 'shown' : 'hidden'}`, () => {
      beforeEach(() => {
        saveViewPref('gb-sidebar-vis', pref);
        applySidebarState();
      });

      for (const [name, open, close] of [
        [
          'the calendar',
          () => click(document.querySelector('.assess-toolbar [data-aview="calendar"]')),
          () => click(document.querySelector('.assess-toolbar [data-aview="assess"]')),
        ],
        [
          'Bulk Edit',
          () => click(document.querySelector('.assess-toolbar [data-aview="bulk"]')),
          () => click(document.querySelector('.assess-toolbar [data-aview="assess"]')),
        ],
      ]) {
        it(`in ${name}: dimmed and named for the view, then given back as it was`, () => {
          expect(StudentListKeep.held()).toBe(false);
          expect(button().hasAttribute('aria-disabled')).toBe(false);
          open();
          StudentListKeep.sync();
          expect(StudentListKeep.held()).toBe(true);
          expect(button().getAttribute('aria-disabled')).toBe('true');
          expect(button().hasAttribute('disabled')).toBe(false);
          expect(button().getAttribute('title')).toBe(HERE);
          expect(button().getAttribute('aria-label')).toBe(HERE);
          // A second sync changes nothing.
          StudentListKeep.sync();
          expect(button().getAttribute('aria-label')).toBe(HERE);
          expect(getViewPref('gb-sidebar-vis')).toBe(pref);

          close();
          StudentListKeep.sync();
          expect(StudentListKeep.held()).toBe(false);
          expect(button().hasAttribute('aria-disabled')).toBe(false);
          expect(button().getAttribute('title')).toBe('Toggle Sidebar');
          expect(button().getAttribute('aria-label')).toBe('Toggle Sidebar');
          expect(getViewPref('gb-sidebar-vis')).toBe(pref);
          expect(layout().classList.contains('sidebar-hidden')).toBe(pref === 'false');
        });
      }
    });
  }

  it('closes the narrow layout’s overlay when a view takes the list’s room', () => {
    layout().classList.add('sidebar-overlay');
    const was = window.setSidebarOverlay;
    const calls = [];
    window.setSidebarOverlay = open => {
      calls.push(open);
      layout().classList.toggle('sidebar-overlay', !!open);
    };
    try {
      click(document.querySelector('.assess-toolbar [data-aview="bulk"]'));
      StudentListKeep.sync();
      expect(calls).toEqual([false]);
      expect(layout().classList.contains('sidebar-overlay')).toBe(false);
    } finally {
      window.setSidebarOverlay = was;
    }
  });
});

describe('switching class and the calendar’s month', () => {
  const month = () => document.querySelector('.acal-month').textContent;

  it('switched in the calendar: the same month; opened on another class: today’s month; the same class: its month', async () => {
    seedClass(CID2, { assessments: [] });
    click(document.querySelector('.assess-toolbar [data-aview="calendar"]'));
    const now = month();
    click(document.querySelector('[data-acal="next"]'));
    const next = month();
    expect(next).not.toBe(now);
    await PageAssignments.switchCourse(CID2);
    expect(document.querySelector('.acal-page')).not.toBeNull();
    expect(month()).toBe(next);

    // Back to the cards, another class, the calendar again: today's month.
    click(document.querySelector('.assess-toolbar [data-aview="assess"]'));
    await PageAssignments.switchCourse(CID);
    click(document.querySelector('.assess-toolbar [data-aview="calendar"]'));
    expect(month()).toBe(now);

    // The same class again: the month it was on.
    click(document.querySelector('[data-acal="next"]'));
    click(document.querySelector('.assess-toolbar [data-aview="assess"]'));
    click(document.querySelector('.assess-toolbar [data-aview="calendar"]'));
    expect(month()).toBe(next);
  });
});
