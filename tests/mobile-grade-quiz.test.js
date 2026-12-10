/**
 * A quiz on the phone's Grade tab (G8; teacher-mobile/grade-quiz.js), on Demo Mode's sample class with the quizCard
 * switch on. The phone counts quizzes in To Grade as the desktop does (Demo To Grade was 7 on the phone and 30 on
 * the desktop), lists a quiz with answers waiting under To Grade, and its sheet says it is graded in its card on
 * Assignments, on a computer, with Grade Everyone; it never offers Grade the N Waiting on a quiz.
 */
import { appSource } from './helpers/app-source.js';
import './setup-mobile.js';
import { runInThisContext } from 'vm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { parseHTML } from 'linkedom';
import { newBankIndex } from './helpers/bc-bank-fixture.js';
import { quizToGrade } from './helpers/quiz-to-grade.js';

const CID = 'sci8';
const PLANT = 'sci8-quiz-plant-growth';
let wasDemo;
let stubDocument = null;
const realOn = BuildFlags.on;

function seedDemo(sendWork) {
  window.isDemoMode = () => true;
  Object.keys(COURSES).forEach(cid => _clearCourseLocalState(cid));
  localStorage.clear();
  localStorage.setItem('fv-build-quizCard', '1');
  CURRICULUM_INDEX = newBankIndex(['SCI8']);
  seedIfNeeded();
  setStudentPageSwitch(CID, true, 'on_return');
  const work = getCourseSubmissions(CID);
  work.course.send_work = sendWork;
  saveDemoStudentWork(CID, work);
}

function page() {
  const dom = parseHTML(
    '<!DOCTYPE html><html><body><div class="m-tab-item" data-tab="grade"></div><div id="m-nav-stack"></div>' +
      '<div id="m-sheet-backdrop" class="u-hidden"></div><div id="m-sheet-container"></div>' +
      '<div id="m-toast"></div></body></html>',
  );
  dom.window.HTMLElement.prototype.scrollTo = function () {};
  dom.window.HTMLElement.prototype.scrollIntoView = function () {};
  globalThis.document = dom.document;
}
const stack = () => document.getElementById('m-nav-stack');
function picker() {
  // html-safe: MGrade.renderPicker escapes names and text; a test page
  stack().innerHTML = MGrade.renderPicker(CID);
  MGrade.filterAssessments(CID);
  return stack();
}
const piece = aid => getAssessments(CID).find(a => a.id === aid);
const row = aid => stack().querySelector('.m-tg-row[data-aid="' + aid + '"]');

beforeAll(() => {
  wasDemo = window.isDemoMode;
  runInThisContext(appSource('shared/seed-data.js'), { filename: 'shared/seed-data.js' });
});
afterAll(() => {
  window.isDemoMode = wasDemo;
  CURRICULUM_INDEX = null;
  localStorage.clear();
});
beforeEach(() => {
  stubDocument = globalThis.document;
  page();
});
afterEach(() => {
  BuildFlags.on = realOn;
  globalThis.document = stubDocument;
});

describe('the phone counts quizzes in To Grade as the desktop does', () => {
  /* The phone loads neither the pictures' data (QuizPictures) nor the student page's sample picture
     (StudentQuizPicture): with quizTypes on, Demo Mode's passage sample once threw there and the phone never
     loaded. Its question has no picture on the phone, and every sample is made. */
  it('with quizTypes on, Demo Mode loads without the picture modules, as the phone does', () => {
    const kept = { pic: window.StudentQuizPicture, data: window.QuizPictures };
    delete window.StudentQuizPicture;
    delete window.QuizPictures;
    try {
      expect(BuildFlags.on('quizTypes')).toBe(true);
      expect(() => seedDemo(true)).not.toThrow();
      const trial = QuizData.get(CID, 'sci8-quiz-bean-trial');
      expect(trial.passages).toHaveLength(1);
      expect(trial.questions.some(q => q.body && q.body.picture)).toBe(false);
      expect(GraderWork.classWorkCounts(CID).tograde).toBeGreaterThan(0);
    } finally {
      window.StudentQuizPicture = kept.pic;
      window.QuizPictures = kept.data;
    }
  });

  it('To Grade and the Grade tab’s badge are GraderWork’s count, quizzes included', () => {
    seedDemo(true);
    const all = GraderWork.classWorkCounts(CID).tograde;
    expect(quizToGrade(CID)).toBeGreaterThan(0);
    expect(MGradePhotos.classToGrade(CID)).toBe(all);
    const root = picker();
    expect(root.querySelector('[data-val="tograde"] .m-seg-count').textContent).toBe(String(all));
    MGradePhotos.syncTabBadge(CID);
    // The tab's badge holds three characters: past 99 it reads 99+ (with quizTypes on, Demo Mode's count is past it).
    expect(document.querySelector('.m-tab-item[data-tab="grade"] .m-tab-badge').textContent).toBe(
      all > 99 ? '99+' : String(all),
    );
  });

  it('lists a quiz with answers waiting under To Grade, with its count and no camera', () => {
    seedDemo(true);
    const n = GraderWork.workCounts(CID, PLANT).tograde;
    expect(n).toBeGreaterThan(0);
    picker();
    expect(row(PLANT).hidden).toBe(false);
    expect(row(PLANT).querySelector('.m-tg-pill').textContent).toBe(n + ' to Grade');
    expect(row(PLANT).querySelector('.m-tg-pill svg')).toBeNull();
    // Its row opens its sheet, not the grader on the N waiting.
    expect(row(PLANT).getAttribute('data-action')).toBe('m-grade-row-menu');
  });

  it('its sheet says where it is graded and offers Grade Everyone, never Grade the N Waiting', () => {
    seedDemo(true);
    const n = GraderWork.workCounts(CID, PLANT).tograde;
    picker();
    MGrade.openRowMenu(CID, PLANT);
    const sheet = document.querySelector('#m-sheet-container .m-tg-menu');
    expect(sheet.querySelector('.m-tg-menu-quiz').textContent).toBe(
      n + ' to grade. A quiz is graded in its card on Assignments, on a computer.',
    );
    const items = Array.from(sheet.querySelectorAll('.m-tg-menu-item .m-tg-menu-title')).map(x => x.textContent);
    expect(items).toEqual(['Grade Everyone']);
    expect(sheet.querySelector('.m-tg-menu-item').getAttribute('data-action')).toBe('m-grade-assess');
    expect(sheet.querySelector('[data-only]')).toBeNull();
  });

  it('a piece that is not a quiz keeps its row menu', () => {
    seedDemo(true);
    picker();
    MGrade.openRowMenu(CID, 'sci8a21');
    expect(document.querySelector('#m-sheet-container .m-tg-menu-quiz')).toBeNull();
    expect(MGradeQuiz.menu(CID, piece('sci8a21'))).toBe(false);
  });

  it('with Send Work off, a quiz waiting still gives the Grade tab its To Grade, as the desktop Inbox shows it', () => {
    seedDemo(false);
    expect(MGradePhotos.on(CID)).toBe(false);
    expect(MGradeQuiz.lists(CID)).toBe(true);
    const root = picker();
    expect(root.querySelector('[data-val="tograde"] .m-seg-count').textContent).toBe(
      String(GraderWork.classWorkCounts(CID).tograde),
    );
    expect(row(PLANT).hidden).toBe(false);
  });

  it('with the switch off, no quiz is counted or listed', () => {
    seedDemo(true);
    BuildFlags.on = name => name !== 'quizCard' && realOn(name);
    expect(MGradeQuiz.waiting(CID, piece(PLANT))).toBe(0);
    expect(quizToGrade(CID)).toBe(0);
    picker();
    expect(row(PLANT).hidden).toBe(true);
  });

  // The phone now runs Demo Mode's first-load confirm and return of two sample quizzes too; with their pieces taken away
  // first (a spec of other work does it), the phone stopped loading ("Cannot read properties of null").
  it('the first-load confirm of the sample quizzes skips a quiz whose piece is gone', () => {
    seedDemo(true);
    localStorage.removeItem('gb-demo-quiz-returned');
    saveAssessments(
      CID,
      getAssessments(CID).filter(a => !/^sci8-quiz-/.test(a.id)),
    );
    expect(() => seedDemoQuizReturned()).not.toThrow();
    // The same for the quizTypes samples' (seedDemoQuizTypesReturned).
    localStorage.removeItem('gb-demo-quiz-types-returned');
    expect(() => seedDemoQuizTypesReturned()).not.toThrow();
  });
});
