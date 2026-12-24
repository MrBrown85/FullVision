/**
 * Take Back, then a Return before its six seconds are up, on the phone (teacher-mobile/grade-take-back.ts,
 * teacher-mobile/tab-grade.ts): the Return is the newer choice, so the grade stays returned. From the Grade tab's
 * To Return list and from a student's card; a Take Back waiting on someone else goes on.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { parseHTML } from 'linkedom';
import { clearClass, seedClass } from './helpers/pin-save-paths.js';

// The page's own listeners, kept as the phone's files load: a press and leaving the app go through them.
const heard = { click: [], pagehide: [] };
const keep = (type, fn) => heard[type]?.push(fn);
document.addEventListener = keep;
const realListen = globalThis.addEventListener;
globalThis.addEventListener = keep;
await import('./setup-mobile.js');
globalThis.addEventListener = realListen;

const CID = 'phone-back-return';
const QUIZ = 'quiz';
const LAB = 'lab';
const state = (sid, aid = QUIZ) => GradeState.stateOf(CID, sid, aid);
const grade = (sid, points, aid = QUIZ) => Grader.setPoints(CID, sid, aid, points);
const stack = () => document.getElementById('m-nav-stack');
const toast = () => document.getElementById('m-toast').textContent;
const leaveTheApp = () => heard.pagehide.forEach(fn => fn());

function openCard(index) {
  // html-safe: MGrade.renderSwiper escapes names and text; a test page
  stack().innerHTML = MGrade.renderSwiper(CID, QUIZ);
  MGrade.setupSwiper(CID, QUIZ);
  MGrade.jumpToStudent(index, true);
}
const takeBack = () => stack().querySelector('#m-grade-return-act [data-m-take-back]');

function returnFromList(aid = QUIZ) {
  // html-safe: MGrade.renderPicker escapes names and text; a test page
  stack().innerHTML = MGrade.renderPicker(CID);
  MGrade.filterAssessments(CID, 'toreturn');
  MGrade.askReturnAll(CID, aid, stack().querySelector('[data-action="m-grade-return-all"]'));
  document.querySelector('#m-sheet-container .m-confirm-ok').onclick();
}
const returnFromCard = (sid, aid = QUIZ) => MGrade.returnFromCard(CID, aid, sid, null, () => {});

let stubDocument;
beforeEach(() => {
  vi.useFakeTimers();
  stubDocument = globalThis.document;
  const { document: doc, window: win } = parseHTML(
    '<!DOCTYPE html><html><body><div id="m-nav-stack"></div><div id="m-sheet-backdrop"></div>' +
      '<div id="m-sheet-container"></div><div id="m-toast"></div></body></html>',
  );
  win.HTMLElement.prototype.scrollTo = () => {};
  win.HTMLElement.prototype.scrollIntoView = () => {};
  globalThis.document = doc;
  seedClass(CID, {
    students: ['s0', 's1'].map(id => ({ id, firstName: 'Kid', lastName: id })),
    learningMaps: { subjects: [], sections: [], _customized: true },
    assessments: [
      { id: QUIZ, title: 'Quiz', scoreMode: 'points', maxPoints: 10, tagIds: [], date: '2026-10-02' },
      { id: LAB, title: 'Lab', scoreMode: 'points', maxPoints: 10, tagIds: [], date: '2026-10-03' },
    ],
    courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
  });
  vi.stubGlobal('getActiveCourse', () => CID);
  vi.stubGlobal('Element', win.Element);
  grade('s0', 5);
  Grader.returnGrades(CID, QUIZ, ['s0']);
  openCard(0);
  const button = takeBack();
  heard.click.forEach(fn => fn({ target: button, preventDefault() {} }));
  expect(toast()).toContain('Taking back');
});
afterEach(() => {
  vi.advanceTimersByTime(20000);
  clearClass(CID);
  vi.unstubAllGlobals();
  vi.useRealTimers();
  globalThis.document = stubDocument;
});

it('a Take Back left alone takes the grade back when its six seconds are up', () => {
  vi.advanceTimersByTime(7000);
  expect(state('s0')).toBe(GradeState.DRAFT);
});

it.each([
  ['Return N Graded in To Return', () => returnFromList()],
  ["Return on a student's card", () => returnFromCard('s0')],
])('%s: a grade changed and returned while its Take Back waits stays returned, and the message goes', (_, press) => {
  grade('s0', 9);
  press();
  expect(state('s0')).toBe(GradeState.RETURNED);
  vi.advanceTimersByTime(1000);
  expect(toast()).toBe('');
  leaveTheApp();
  vi.advanceTimersByTime(7000);
  expect(state('s0')).toBe(GradeState.RETURNED);
  openCard(0);
  expect(takeBack()).not.toBe(null);
});

it.each([
  ['Return N Graded in To Return', () => returnFromList()],
  ["Return on a student's card", () => returnFromCard('s1')],
])("%s: a Return of someone else's grade leaves the waiting Take Back to finish", (_, press) => {
  grade('s1', 6);
  press();
  expect(toast()).toContain('Taking back');
  vi.advanceTimersByTime(7000);
  expect([state('s0'), state('s1')]).toEqual([GradeState.DRAFT, GradeState.RETURNED]);
});

it.each([
  ['Return N Graded in To Return', () => returnFromList(LAB)],
  ["Return on a student's card", () => returnFromCard('s0', LAB)],
])("%s: a Return of the student's other assessment leaves the waiting Take Back to finish", (_, press) => {
  grade('s0', 6, LAB);
  press();
  expect(state('s0', LAB)).toBe(GradeState.RETURNED);
  vi.advanceTimersByTime(7000);
  expect([state('s0'), state('s0', LAB)]).toEqual([GradeState.DRAFT, GradeState.RETURNED]);
});

it('a message that has taken the place of the Take Back stays when the Take Back is dropped', () => {
  grade('s0', 9);
  MComponents.showToast('Saved');
  returnFromCard('s0');
  vi.advanceTimersByTime(1000);
  expect(toast()).toBe('Saved');
});
