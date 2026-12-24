/**
 * Take Back, then Return before its six seconds are up, in the gradebook (teacher/page-gradebook.ts,
 * teacher/take-back-ui.ts) and with Return Them, Then Print (teacher/drafts-before-print.ts): the Return is the newer
 * choice, so the grade stays returned.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { click, fire, mount, unmount } from './helpers/gradebook-dom.js';
import { clearClass, seedClass } from './helpers/pin-save-paths.js';
import { DraftsBeforePrint } from '../teacher/drafts-before-print.ts';
import { takeBackPressed } from '../teacher/take-back-ui.ts';

const CID = 'back-return';
const QUIZ = 'quiz';
const LAB = 'lab';
const state = (sid, aid = QUIZ) => GradeState.stateOf(CID, sid, aid);
const toast = () => document.getElementById('undo-toast')?.textContent ?? '';
const grade = (sid, points, aid = QUIZ) => setPointsScore(CID, sid, aid, points);

function pressReturn(aid) {
  PageGradebook.render();
  fire(document.querySelector(`.gb-grid-colhead[data-aid="${aid}"] .gb-grid-colhead-label`), 'contextmenu');
  const items = [...document.querySelectorAll('.gb-ctx-menu .gb-ctx-item')];
  click(items.find(item => /^Return 1 Graded/.test(item.textContent.trim())));
}

const returnThenPrint = aid => DraftsBeforePrint.returnAll(DraftsBeforePrint.find(CID, [aid], ['s0', 's1']));

beforeEach(() => {
  vi.useFakeTimers();
  const seed = () =>
    seedClass(CID, {
      students: ['s0', 's1'].map(id => ({ id, firstName: 'Kid', lastName: id })),
      learningMaps: { subjects: [], sections: [], _customized: true },
      assessments: [
        { id: QUIZ, title: 'Quiz', scoreMode: 'points', maxPoints: 10, tagIds: [], date: '2026-10-02' },
        { id: LAB, title: 'Lab', scoreMode: 'points', maxPoints: 10, tagIds: [], date: '2026-10-03' },
      ],
      courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
    });
  mount(seed, { course: CID });
  vi.stubGlobal('Event', document.defaultView.Event);
  vi.stubGlobal('CustomEvent', document.defaultView.CustomEvent);
  grade('s0', 5);
  Grader.returnGrades(CID, QUIZ, ['s0']);
  takeBackPressed(CID, QUIZ, ['s0'], false);
  expect(toast()).toContain('Taking back');
});
afterEach(() => {
  unmount();
  clearClass(CID);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it.each([
  ['Return in the gradebook', pressReturn],
  ['Return Them, Then Print', returnThenPrint],
])('%s: a grade changed and returned while its Take Back waits stays returned, and the message goes', (_, press) => {
  grade('s0', 9);
  press(QUIZ);
  expect(state('s0')).toBe(GradeState.RETURNED);
  vi.advanceTimersByTime(7000);
  expect(state('s0')).toBe(GradeState.RETURNED);
  expect(toast()).toBe('');
});

it.each([
  ['Return in the gradebook', pressReturn],
  ['Return Them, Then Print', returnThenPrint],
])("%s: a Return of someone else's grade leaves the waiting Take Back to finish", (_, press) => {
  grade('s1', 6);
  press(QUIZ);
  expect(toast()).toContain('Taking back');
  vi.advanceTimersByTime(7000);
  expect([state('s0'), state('s1')]).toEqual([GradeState.DRAFT, GradeState.RETURNED]);
});

it.each([
  ['Return in the gradebook', pressReturn],
  ['Return Them, Then Print', returnThenPrint],
])("%s: a Return of the student's other assessment leaves the waiting Take Back to finish", (_, press) => {
  grade('s0', 6, LAB);
  press(LAB);
  expect(toast()).toContain('Taking back');
  vi.advanceTimersByTime(7000);
  expect([state('s0'), state('s0', LAB)]).toEqual([GradeState.DRAFT, GradeState.RETURNED]);
});
