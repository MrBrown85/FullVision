/**
 * Preview as Student in the old computer app's Class Settings (teacher/): its
 * card, its button, and when a redraw of that tab closes the preview. The
 * preview itself is tests/preview-student.test.js. This file goes with
 * teacher/.
 */
import './setup.js';
import { parseHTML } from 'linkedom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seedClass, clearClass } from './helpers/pin-save-paths.js';

const CID = 'pv-class';
const OTHER = 'pv-other';
const S1 = 'pv-jordan';
const S2 = 'pv-avery';

const HELD = { student_page_enabled: true, return_grades: 'on_return' };

const piece = (id, title, date, extra) =>
  Object.assign({ id, title, date, dueDate: date, type: 'summative', weight: 1, tagIds: ['t1'] }, extra);
const ASSESSMENTS = [
  piece('essay', 'Returned Essay', '2026-10-01'),
  piece('poster', 'Draft Poster', '2026-10-05'),
  piece('reflect', 'Changed Reflection', '2026-10-08'),
  piece('quiz', 'Quick Check', '2026-10-10', { scoreMode: 'points', maxPoints: 10 }),
];
const lv = value => ({ value, modifier: 0, comment: null });
const copy = parts =>
  Object.assign({ v: 1, value: null, modifier: 0, comment: null, tags: {}, criteria: {}, checks: [] }, parts);
const cell = w => ({
  score: { value: w.value == null ? null : w.value, modifier: 0, comment: w.comment || null, status: null },
  tag_scores: Object.entries(w.tags || {}).map(([tag_id, r]) => Object.assign({ tag_id }, r)),
  rubric_scores: [],
});

let doc;
let stub;

function seed(config, gradingSystem, noComments) {
  localStorage.clear();
  clearClass(CID);
  const assessments = structuredClone(ASSESSMENTS);
  const cells = {
    [S1]: {
      essay: cell({ comment: noComments ? null : 'Well done.', tags: { t1: lv(3) } }),
      poster: cell({ comment: 'DRAFT-SECRET poster', tags: { t1: lv(1) } }),
      reflect: cell({ comment: 'DRAFT-SECRET reflection', tags: { t1: lv(1) } }),
      quiz: cell({ value: 8 }),
    },
  };
  seedClass(CID, {
    students: [
      { id: S1, firstName: 'Jordan', lastName: 'Reyes' },
      { id: S2, firstName: 'Avery', lastName: 'Kim' },
    ],
    assessments,
    scores: _gradebookCellsToScoreCache(CID, assessments, cells).scores,
    learningMaps: { sections: [{ id: 'sec1', name: 'Questioning', tags: [{ id: 't1', label: 'Questioning' }] }] },
    courseConfigs: config === undefined ? structuredClone(HELD) : config,
    gradeReturns: {
      essay: { [S1]: { is_draft: false, returned_at: '2026-11-03T18:00:00Z' } },
      poster: { [S1]: { is_draft: true } },
      reflect: {
        [S1]: {
          is_draft: true,
          returned_at: '2026-11-01T18:00:00Z',
          returned_copy: copy({ comment: noComments ? null : 'Good start.', tags: { t1: lv(3) } }),
        },
      },
      quiz: { [S1]: { is_draft: false, returned_at: '2026-11-04T18:00:00Z' } },
    },
  });
  COURSES[CID] = { id: CID, name: 'Socials 10', block: 'C', gradingSystem: gradingSystem || 'both', gradeLevel: '10' };
  delete _returnedSets[CID];
  clearProfCache();
}

function openSettings(cid) {
  DashClassManager.resetState();
  DashClassManager.configure({ activeCourse: cid || CID, onRender() {}, onCourseChange() {} });
  DashClassManager.openClassManager('student-page');
}
const overlay = () => doc.getElementById('preview-student');
const text = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');

// Chooses a student in the list (linkedom's select has no value setter).
function pick(select, value) {
  [...select.querySelectorAll('option')].forEach(o => {
    if (o.getAttribute('value') === value) o.setAttribute('selected', '');
    else o.removeAttribute('selected');
  });
}
function openPreview() {
  const button = doc.getElementById('sp-preview-open');
  expect(button).toBeTruthy();
  DashClassManager.handleAction('spPreview', button);
  return overlay();
}

let original;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-10T20:00:00Z'));
  stub = globalThis.document;
  const dom = parseHTML(
    '<!DOCTYPE html><html><body><div id="page-toolbar-mount"></div><div id="page-layout"><div id="sidebar-mount"></div><div id="main"></div></div></body></html>',
  );
  doc = dom.document;
  // linkedom keeps no focus: focus() sets document.activeElement.
  let active = null;
  Object.defineProperty(doc, 'activeElement', {
    configurable: true,
    get: () => (active && active.isConnected ? active : doc.body),
  });
  const proto = Object.getPrototypeOf(Object.getPrototypeOf(doc.createElement('div')));
  proto.focus = function () {
    active = this;
  };
  if (!proto.scrollIntoView) proto.scrollIntoView = function () {};
  globalThis.document = doc;
  globalThis.CSS = globalThis.CSS || { escape: s => String(s) };
  original = { setUrl: Router.setUrl, getSupabase: globalThis.getSupabase, useSupabase: _useSupabase };
  Router.setUrl = () => {};
  seed();
});
afterEach(() => {
  PreviewStudent.close();
  DashClassManager.resetState();
  CmStudentPage._reset();
  Router.setUrl = original.setUrl;
  globalThis.getSupabase = original.getSupabase;
  _useSupabase = original.useSupabase;
  globalThis.document = stub;
  clearClass(CID);
  clearClass(OTHER);
  vi.useRealTimers();
});

describe('the door in Class Settings › Student Page', () => {
  it('is there with the board’s words, a student list and Open Preview', () => {
    openSettings();
    const card = doc.querySelector('.sp-preview');
    expect(text(card.querySelector('h2'))).toBe('Preview as Student');
    expect(text(card.querySelector('.cm-hint'))).toBe('See the page exactly as one student sees it. Nothing is sent.');
    const select = card.querySelector('#sp-preview-student');
    expect(select.getAttribute('aria-label')).toBe('Student');
    expect([...select.querySelectorAll('option')].map(o => text(o))).toEqual(['Avery Kim', 'Jordan Reyes']);
    expect(text(doc.getElementById('sp-preview-open'))).toBe('Open Preview');
  });

  it('is not there for a class whose student page is off', () => {
    seed({});
    openSettings();
    expect(doc.querySelector('.sp-preview')).toBeNull();
    DashClassManager.handleAction('spPreview', { dataset: {}, closest: () => null });
    expect(overlay()).toBeNull();
  });

  it('opens the student chosen in the list', () => {
    openSettings();
    const select = doc.getElementById('sp-preview-student');
    pick(select, S1);
    DashClassManager.handleChange(select);
    openPreview();
    expect(text(overlay().querySelector('#ps-title'))).toBe('Previewing as Jordan Reyes');
    // The list remembers the student while Class Settings is open.
    PreviewStudent.close();
    openSettings();
    expect(doc.getElementById('sp-preview-student').value).toBe(S1);
  });
});

describe('Class Settings › Student Page: the board’s two columns', () => {
  it('the intro line; Student Page and the full card list on the left; the cards in short and Preview on the right', () => {
    openSettings();
    expect(text(doc.querySelector('.sp-card .sp-intro'))).toBe(
      'What students can do when they open their page with their card. Each one is off until you turn it on.',
    );
    const main = doc.querySelector('.sp-layout > .sp-main');
    const aside = doc.querySelector('.sp-layout > .sp-aside');
    expect([...main.children].map(c => c.className.split(' ')[1])).toEqual(['sp-card', 'sc-card']);
    expect([...aside.children].map(c => c.className.split(' ')[1])).toEqual(['sc-summary', 'sp-preview']);
    const sum = aside.querySelector('.sc-summary');
    expect(text(sum.querySelector('.cm-grade-title'))).toBe('Student Cards');
    expect(text(sum.querySelector('button'))).toBe('Manage Cards');
    // The last row says where questionnaires are answered and set up.
    const rows = [...doc.querySelectorAll('.sp-card .sp-row-title')].map(text);
    expect(rows[rows.length - 1]).toBe('Reflections');
    expect(text(doc.querySelector('.sp-card .sp-questionnaires .cm-hint'))).toBe(
      'Students answer them on their page’s Reflect tab, with the same card. Turn them on under Reflect, here in Class Settings.',
    );
  });

  it('Manage Cards takes the focus to the full Student Cards list', () => {
    openSettings();
    const button = doc.querySelector('.sc-summary button');
    expect(DashClassManager.handleAction('spCardsManage', button)).toBe(true);
    expect(doc.activeElement).toBe(doc.getElementById('sc-title'));
    expect(doc.activeElement.closest('.sc-card')).toBeTruthy();
  });
});

describe('the preview', () => {
  function openJordan() {
    openSettings();
    const select = doc.getElementById('sp-preview-student');
    pick(select, S1);
    DashClassManager.handleChange(select);
    return openPreview();
  }

  it('a redraw of Class Settings for another class closes it; for this class it draws again', () => {
    seedClass(OTHER, { students: [{ id: 'x', firstName: 'X', lastName: 'Y' }], courseConfigs: structuredClone(HELD) });
    COURSES[OTHER] = { id: OTHER, name: 'Other', gradingSystem: 'proficiency' };
    openJordan();
    CmStudentPage.render(CID);
    expect(PreviewStudent.isOpen()).toBe(true);
    CmStudentPage.render(OTHER);
    expect(PreviewStudent.isOpen()).toBe(false);
    expect(overlay()).toBeNull();
    // A refresh with nothing open does nothing.
    PreviewStudent.refresh(CID);
    expect(overlay()).toBeNull();
  });

  it('closes when the class’s student page is turned off', () => {
    openJordan();
    saveCourseConfig(CID, Object.assign({}, getCourseConfig(CID), { student_page_enabled: false }));
    CmStudentPage.render(CID);
    expect(PreviewStudent.isOpen()).toBe(false);
  });
});
