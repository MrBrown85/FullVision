/**
 * The Assignments page's three views, Assess | Calendar | Bulk Edit (teacher/assign-views.js; Colin, Dec 2 2026:
 * "Assess - Calendar - Bulk Edit", "Keep it in", "Switch, then button";
 * docs/decisions/2026-12-02-assignments-views-switch.md). What the switch draws, where, its keys and focus, the
 * view kept on the device, and that nothing else leads between the views. Which of the switch and the button
 * shows at a window size, and the button's menu, need a real layout: e2e/assignments-views.spec.js.
 */
import './setup.js';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { U, seedClass, clearClass, click, key, openAssignments, closePages } from './helpers/pin-save-paths.js';

const CID = U(1);
const A1 = U(31);
const A2 = U(32);
const Q = U(41);
let wasDemo;

function seed() {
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
      { id: A1, title: 'Density Lab', tagIds: [Q], date: '2026-10-10', dueDate: '2026-10-17' },
      { id: A2, title: 'Unit Quiz', tagIds: [Q], date: '2026-10-11', dueDate: '2026-10-18' },
    ],
  });
}

const tabs = () => Array.from(document.querySelectorAll('.assess-toolbar .atb-views [role="tab"]'));
const chosen = () =>
  tabs()
    .filter(t => t.getAttribute('aria-selected') === 'true')
    .map(t => t.dataset.aview);
const go = view => click(document.querySelector('.assess-toolbar [data-aview="' + view + '"]'));
const shown = () =>
  document.querySelector('#main .acal-page')
    ? 'calendar'
    : document.querySelector('#main .alv-page')
      ? 'bulk'
      : document.querySelector('#main .assess-card')
        ? 'assess'
        : 'none';

function assessView() {
  AssignList.setView(false);
  AssignCalendar.setOn(false);
}
beforeEach(() => {
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
  localStorage.clear();
  assessView();
});
afterEach(() => {
  closePages();
  clearClass(CID);
  localStorage.clear();
  assessView();
  window.isDemoMode = wasDemo;
});

describe('the switch', () => {
  it('is a plain .seg of three tabs, Assess first, after the class picker and before Search', () => {
    openAssignments(seed, CID, {});
    const seg = document.querySelector('.assess-toolbar .atb-views');
    expect(seg.className).toBe('seg atb-views');
    expect(seg.getAttribute('role')).toBe('tablist');
    expect(seg.getAttribute('aria-label')).toBe('View');
    expect(tabs().map(t => t.textContent)).toEqual(['Assess', 'Calendar', 'Bulk Edit']);
    expect(tabs().map(t => t.className)).toEqual(['seg-btn', 'seg-btn', 'seg-btn']);
    expect(chosen()).toEqual(['assess']);
    // Only the chosen view is a Tab stop.
    expect(tabs().map(t => t.getAttribute('tabindex'))).toEqual(['0', '-1', '-1']);
    // Before it only the class picker and, for a course with sections, its sections.
    const before = [];
    for (let el = seg.previousElementSibling; el; el = el.previousElementSibling) before.unshift(el);
    expect(before[0].classList.contains('assess-course-select')).toBe(true);
    expect(before.slice(1).every(el => el.classList.contains('assess-sibling-toggle'))).toBe(true);
    expect(seg.nextElementSibling.classList.contains('atb-search')).toBe(true);
    // Words only: no icon in the switch. Each holds room for its bold, as Show's do ("Plan for two digits").
    expect(seg.querySelector('svg')).toBeNull();
    expect(tabs().map(t => t.querySelector('.atb-lab').dataset.t)).toEqual(['Assess', 'Calendar', 'Bulk Edit']);
    // Beside the switch, New keeps its whole name.
    expect(document.querySelector('.atb-new-main').textContent).toBe('+ New Assessment');
    expect(document.querySelector('.atb-new-main').hasAttribute('aria-label')).toBe(false);
  });

  it('opens each view, marks it chosen, keeps it on the device, and gives the focus to it', () => {
    openAssignments(seed, CID, {});
    for (const [view, list, cal] of [
      ['calendar', null, '1'],
      ['bulk', 'list', null],
      ['assess', null, null],
      ['bulk', 'list', null],
      ['calendar', null, '1'],
      ['assess', null, null],
    ]) {
      go(view);
      expect(shown()).toBe(view);
      expect(AssignViews.current()).toBe(view);
      expect(chosen()).toEqual([view]);
      expect(tabs().map(t => t.getAttribute('tabindex'))).toEqual(
        ['assess', 'calendar', 'bulk'].map(v => (v === view ? '0' : '-1')),
      );
      expect(localStorage.getItem('fv-assign-view')).toBe(list);
      expect(localStorage.getItem('fv-assign-calendar')).toBe(cal);
      expect(document.activeElement).toBe(document.querySelector('.atb-views [aria-selected="true"]'));
      // The student list is held only outside Assess.
      expect(!!document.querySelector('[data-hides-student-list]')).toBe(view !== 'assess');
    }
  });

  it('the chosen view clicked again changes nothing', () => {
    openAssignments(seed, CID, {});
    go('bulk');
    const page = document.querySelector('#main .alv-page');
    go('bulk');
    expect(document.querySelector('#main .alv-page')).toBe(page);
  });

  it('← → Home End move the keyboard along the three without opening one; the page draws nothing', () => {
    openAssignments(seed, CID, {});
    const [assess, calendar, bulk] = tabs();
    assess.focus();
    const e = key(assess, 'ArrowRight');
    expect(e.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(calendar);
    key(calendar, 'ArrowRight');
    expect(document.activeElement).toBe(bulk);
    // The end stays at the end.
    key(bulk, 'ArrowRight');
    expect(document.activeElement).toBe(bulk);
    key(bulk, 'Home');
    expect(document.activeElement).toBe(assess);
    key(assess, 'ArrowLeft');
    expect(document.activeElement).toBe(assess);
    key(assess, 'End');
    expect(document.activeElement).toBe(bulk);
    key(bulk, 'ArrowLeft');
    expect(document.activeElement).toBe(calendar);
    expect(shown()).toBe('assess');
    expect(chosen()).toEqual(['assess']);
  });

  it('a view left open opens again with the page, chosen in the switch', () => {
    openAssignments(
      () => {
        seed();
        AssignCalendar.setOn(true);
      },
      CID,
      {},
    );
    expect(shown()).toBe('calendar');
    expect(chosen()).toEqual(['calendar']);
  });
});

describe('nothing else leads between the views', () => {
  for (const view of ['assess', 'calendar', 'bulk'])
    it(`in ${view}: no Done Editing, no Back to List, and ⋯ holds no view`, () => {
      openAssignments(seed, CID, {});
      go(view);
      const bar = document.querySelector('.assess-toolbar');
      expect(bar.querySelector('[data-alv-view], [data-acal]')).toBeNull();
      expect(bar.textContent).not.toMatch(/Done Editing|Back to List/);
      const more = Array.from(document.querySelectorAll('.atb-more-wrap .assess-menu-item')).map(b =>
        b.textContent.trim(),
      );
      expect(more).not.toContain('Bulk Edit');
      expect(more).not.toContain('Calendar');
      expect(more[more.length - 1]).toBe('Rubrics');
      if (view !== 'assess') expect(more).toEqual(['Rubrics']);
    });
});

describe('the parts other files use', () => {
  it('names the three views with their icons', () => {
    expect(AssignViews.VIEWS.map(v => [v.key, v.label, v.icon])).toEqual([
      ['assess', 'Assess', 'assess'],
      ['calendar', 'Calendar', 'calendar'],
      ['bulk', 'Bulk Edit', 'checklist'],
    ]);
    for (const v of AssignViews.VIEWS) expect(LINE_ICONS[v.icon]).toMatch(/^<svg aria-hidden="true"/);
    expect(LINE_ICONS.check).toMatch(/^<svg aria-hidden="true"/);
  });

  it('hears To Return come and go without a draw, so the fit measures what Show holds', () => {
    expect(readSource('teacher/assign-show.js')).toContain('if (G.AssignViews) G.AssignViews.returned(cid, ret);');
    expect(AssignViews.kind()).toBe('switch');
  });

  it('draws the toolbar through KeepDom, then the control that fits', () => {
    expect(readSource('teacher/assign-form-tips.js')).toContain(
      "AssignViews.draw(/** @type {Element} */ (document.getElementById('page-toolbar-mount')), result.toolbarHtml);",
    );
  });
});

function readSource(rel) {
  return readFileSync(new URL('../' + rel, import.meta.url), 'utf-8');
}
