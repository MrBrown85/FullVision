/**
 * The phone's Grade tab with student work (S7-F1, S7-F2), on Demo Mode's
 * sample work (Science 8, Cell Microscope Lab).
 *
 * - With the build switch or Send Work off, nothing new is drawn: the list
 *   opens on Recent, no To Grade, no row menu, no work on a card.
 * - With both on: the counts (to grade, not in) come from
 *   teacher-mobile/grade-photos.ts, the list opens on To Grade, the ⋯ menu
 *   offers Grade the N Waiting, and the grading screen can grade only the
 *   work waiting, with the pages and the student's note on the card.
 */
import { appSource } from './helpers/app-source.js';
import './setup-mobile.js';
import { runInThisContext } from 'vm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { parseHTML } from 'linkedom';
import { newBankIndex } from './helpers/bc-bank-fixture.js';
import { ungradeLabNotSent } from './helpers/demo-lab-not-in.js';
import { phoneReadsNoQuiz } from './helpers/phone-no-quiz.js';
import { answerDemoGroups } from './helpers/demo-groups-answered.js';

const CID = 'sci8';
const LAB = 'sci8a1';
// Light Refraction Lab: the sample's piece with work waiting (ruling 115).
const LIGHT = 'sci8a21';
let wasDemo;

function seedDemo() {
  window.isDemoMode = () => true;
  Object.keys(COURSES).forEach(cid => _clearCourseLocalState(cid));
  localStorage.clear();
  CURRICULUM_INDEX = newBankIndex(['SCI8']);
  seedIfNeeded();
}

// Clear `sid`'s grade on the lab with the switch off, so their work waits.
function clearLab(sid) {
  const a = getAssessments(CID).find(x => x.id === LAB);
  const keys = [...new Set((getScores(CID)[sid] || []).filter(e => e.assessmentId === LAB).map(e => e.tagId))];
  Grader.setOverallComment(CID, sid, LAB, '');
  getRubricCheckIds(CID, sid, LAB).forEach(id => Grader.setTick(CID, sid, LAB, id, false));
  if (keys.length) Grader.clearScore(CID, getScores(CID), sid, a, keys);
}

function turnOn({ sendWork = true, page = true } = {}) {
  if (page) setStudentPageSwitch(CID, true, 'on_return');
  const work = getCourseSubmissions(CID);
  work.course.send_work = sendWork;
  saveDemoStudentWork(CID, work);
}

/* A linkedom page with the holders teacher-mobile/index.html has. */
let stubDocument = null;
function page() {
  const dom = parseHTML(
    '<!DOCTYPE html><html><body><div id="m-nav-stack"></div>' +
      '<div id="m-sheet-backdrop" class="u-hidden"></div><div id="m-sheet-container"></div>' +
      '<div id="m-toast"></div></body></html>',
  );
  dom.window.HTMLElement.prototype.scrollTo = function () {};
  dom.window.HTMLElement.prototype.scrollIntoView = function () {};
  globalThis.document = dom.document;
}
const stack = () => document.getElementById('m-nav-stack');

// The Grade tab's list, drawn as shell.js draws a tab.
function picker() {
  // html-safe: MGrade.renderPicker escapes names and text; a test page
  stack().innerHTML = MGrade.renderPicker(CID);
  MGrade.filterAssessments(CID);
  return stack();
}
// A grading screen, drawn as shell.js draws it.
function grading(opts) {
  // html-safe: MGrade.renderSwiper escapes names and text; a test page
  stack().innerHTML = MGrade.renderSwiper(CID, LAB, opts);
  return stack();
}

phoneReadsNoQuiz();
beforeAll(() => {
  wasDemo = window.isDemoMode;
  runInThisContext(appSource('shared/seed-data.js'), { filename: 'shared/seed-data.js' });
});
afterAll(() => {
  window.isDemoMode = wasDemo;
  CURRICULUM_INDEX = null;
  localStorage.clear();
});
afterEach(() => {
  globalThis.document = stubDocument;
});
beforeEach(async () => {
  stubDocument = globalThis.document;
  page();
  seedDemo();
  await answerDemoGroups();
  // The students who sent nothing have no grade yet, so they are Not In.
  ungradeLabNotSent(CID, LAB);
  clearLab('st2');
  clearLab('st3');
});

describe('with the build switch or Send Work off', () => {
  it.each([
    ['nothing on', { page: false, sendWork: false }],
    ['the student page on, Send Work off', { page: true, sendWork: false }],
    ['Send Work on, the student page off', { page: false, sendWork: true }],
  ])('%s: the list is as it was', (_, opts) => {
    turnOn(opts);
    expect(MGradePhotos.on(CID)).toBe(false);
    expect(
      MGradePhotos.toGrade(
        CID,
        getAssessments(CID).find(a => a.id === LAB),
      ),
    ).toEqual([]);
    const root = picker();
    expect(root.querySelector('[data-val="tograde"]')).toBeNull();
    expect(root.querySelector('[data-val="recent"]')).not.toBeNull();
    // The rows have no counts, no ⋯ and no All Caught Up: the line of category, date and count.
    expect(root.querySelector('.m-tg-pill, .m-tg-notin, .m-tg-more, #m-grade-caught')).toBeNull();
    expect(grading().querySelector('.m-work')).toBeNull();
  });
});

describe('with the student page and Send Work on', () => {
  beforeEach(() => turnOn());

  it('counts the work waiting and the students not in', () => {
    const a = getAssessments(CID).find(x => x.id === LAB);
    expect(MGradePhotos.toGrade(CID, a)).toEqual(['st2', 'st3']);
    // Ten sent (one on paper): everyone else is not in.
    expect(MGradePhotos.notIn(CID, a)).toHaveLength(getStudents(CID).length - 10);
    // 2 on the lab, and 6 on Light Refraction Lab (Aiden's pair counts once).
    expect(MGradePhotos.classToGrade(CID)).toBe(8);
    // A grade started is no longer waiting.
    Grader.setOverallComment(CID, 'st2', LAB, 'Good labels.');
    expect(MGradePhotos.toGrade(CID, a)).toEqual(['st3']);
  });

  it('opens on To Grade, with the row’s counts and the ⋯ menu', () => {
    const root = picker();
    const seg = root.querySelector('[data-val="tograde"]');
    expect(seg.classList.contains('m-seg-active')).toBe(true);
    expect(seg.textContent).toBe('To Grade8');
    const row = root.querySelector('.m-tg-row[data-aid="' + LAB + '"]');
    expect(row.hidden).toBe(false);
    expect(row.querySelector('.m-tg-pill').textContent).toBe('2 to Grade');
    expect(row.querySelector('.m-tg-notin').textContent).toBe(getStudents(CID).length - 10 + ' Not In');
    // What waits is the row's line; the category and date are left off it.
    expect(row.querySelector('.m-tg-line')).toBeNull();
    expect(row.querySelector('[data-action="m-grade-row-menu"]').getAttribute('aria-label')).toBe(
      'More for Cell Microscope Lab',
    );
    const light = root.querySelector('.m-tg-row[data-aid="' + LIGHT + '"]');
    expect(light.hidden).toBe(false);
    expect(light.querySelector('.m-tg-pill').textContent).toBe('6 to Grade');
    // A piece with nothing waiting is not on To Grade.
    const other = [...root.querySelectorAll('.m-tg-row')].filter(
      r => r.getAttribute('data-aid') !== LAB && r.getAttribute('data-aid') !== LIGHT,
    );
    expect(other.length).toBeGreaterThan(0);
    other.forEach(r => expect(r.hidden).toBe(true));
    expect(root.querySelector('#m-grade-caught').hidden).toBe(true);
  });

  it('says All Caught Up when nothing waits', () => {
    Grader.setOverallComment(CID, 'st2', LAB, 'Done.');
    Grader.setOverallComment(CID, 'st3', LAB, 'Done.');
    GraderWork.workCounts(CID, LIGHT).ids.tograde.forEach(sid => Grader.setOverallComment(CID, sid, LIGHT, 'Done.'));
    const caught = picker().querySelector('#m-grade-caught');
    expect(caught.hidden).toBe(false);
    expect(caught.textContent).toBe('All Caught UpNothing is waiting to grade in Science 8.See All Assessments');
  });

  it('the row menu: Grade the 2 Waiting, from the first, and Grade Everyone', () => {
    picker();
    MGrade.openRowMenu(CID, LAB);
    const menu = document.querySelector('#m-sheet-container .m-tg-menu');
    const items = [...menu.querySelectorAll('.m-tg-menu-item')].map(b => b.textContent);
    // The board's menu also has Add Work for the N Not In and Work Wall (S14 follow-up), and Split a Scan where the
    // desktop offers Add Work for the Class (B7): tests/setup-mobile.js loads every phone file its entry runs, so
    // split-scan.js is here as it is on the phone.
    const notIn = MGradePhotos.notIn(
      CID,
      getAssessments(CID).find(a => a.id === LAB),
    );
    const names = notIn
      .map(sid => getStudents(CID).find(s => s.id === sid))
      .map(s => displayNameFirst(s) + ' ' + s.lastName.charAt(0) + '.')
      .join(', ');
    expect(items).toEqual([
      'Grade the 2 WaitingStarts with Noor Al-Rashid',
      'Add Work for the ' + notIn.length + ' Not In' + names,
      'Split a Scan' + 'One PDF of everyone’s pages',
      'Work Wall' + 'Everyone’s work side by side',
      'Grade Everyone' + 'All ' + getStudents(CID).length + ', in roster order',
    ]);
    expect(menu.querySelector('[data-only="tograde"]').getAttribute('data-aid')).toBe(LAB);
    MComponents.dismissSheet();
  });

  it('grades only the work waiting, with the pages and the note on the card', () => {
    grading({ only: 'tograde' });
    const cards = document.querySelectorAll('.m-swiper-card');
    expect([...cards].map(c => c.getAttribute('data-sid'))).toEqual(['st2', 'st3']);
    // A segment of the progress line for each, and no count of them in the bar.
    expect(document.querySelectorAll('#m-grade-progress .m-prog-seg')).toHaveLength(2);
    expect(document.body.textContent).not.toContain('to grade');
    expect(MGrade.gradingOnly()).toBe('tograde');
    const noor = cards[0];
    expect(noor.querySelector('.m-work-note').textContent).toBe('Page 2 has my answers.');
    expect(noor.querySelectorAll('.m-work-page img')).toHaveLength(2);
    expect(noor.querySelector('.m-work-count').textContent).toBe('1 of 2');
    expect(noor.querySelector('.m-work-pin-btn').getAttribute('aria-label')).toBe('Show Noor’s photos');
    // Mark Up and Full Screen are on the paper.
    expect(noor.querySelector('.m-work-full').getAttribute('aria-label')).toBe('Full Screen');
    // Graded on the way, a card stays in the progress line.
    Grader.setOverallComment(CID, 'st2', LAB, 'Good labels.');
    expect(MGrade.studentCardIndex(CID, LAB, 'st3')).toBe(1);
    // Opened for everyone, it is the whole class again.
    grading();
    expect(MGrade.gradingOnly()).toBeNull();
  });

  it('a student’s note is text, never markup', () => {
    const work = getCourseSubmissions(CID);
    work.submissions.find(s => s.enrollment_id === 'st2' && s.assessment_id === LAB).note = '<b>hi</b>';
    saveDemoStudentWork(CID, work);
    grading({ only: 'tograde' });
    const note = document.querySelector('.m-work-note');
    expect(note.querySelector('b')).toBeNull();
    expect(note.textContent).toBe('<b>hi</b>');
  });

  it('Unsubmit is under ⋯ on a card with photos: the confirm, then the work goes and Add Work is back', async () => {
    grading();
    const card = () => document.querySelector('.m-swiper-card[data-sid="st2"]');
    // Not on the card; under ⋯, for the card on screen.
    expect(card().querySelector('[data-action="m-work-unsubmit"]')).toBeNull();
    MGrade.jumpToStudent(MGrade.studentCardIndex(CID, LAB, 'st2'), true);
    MGradeLook.openMore();
    const btn = document.querySelector('#m-sheet-container .m-more-sheet [data-action="m-work-unsubmit"]');
    expect(btn.textContent).toBe('Unsubmit');
    MGradePhotos.askUnsubmit(CID, LAB, 'st2', btn);
    const sheet = document.querySelector('#m-sheet-container .m-confirm-sheet');
    expect(sheet.querySelector('#m-confirm-title').textContent).toBe('Unsubmit Noor’s Work?');
    expect(sheet.querySelector('#m-confirm-text').textContent).toMatch(
      /^Noor’s 2 photos for Cell Microscope Lab are deleted, .* grade and your comments stay\. Deleted photos can’t come back\.$/,
    );
    expect(sheet.querySelector('.m-confirm-ok').textContent).toBe('Unsubmit');
    expect(sheet.querySelector('.m-group-sheet-cancel').textContent).toBe('Keep It');
    sheet.querySelector('.m-confirm-ok').onclick();
    for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r, 0));
    expect(getStudentSubmission(CID, 'st2', LAB)).toBeNull();
    expect(MGrade.moreContext().canUnsubmit).toBe(false);
    expect(card().querySelector('[data-action="m-add-work"]')).not.toBeNull();
  });

  it('Unsubmit on work handed in on paper asks lightly', () => {
    grading();
    const card = document.querySelector('.m-swiper-card[data-sid="st6"]');
    expect(card.querySelector('.m-work-onpaper').textContent).toBe('Handed in on paper');
    MGradePhotos.askUnsubmit(CID, LAB, 'st6', card);
    const text = document.querySelector('#m-sheet-container #m-confirm-text').textContent;
    expect(text).toMatch(
      /^Ethan’s work on Cell Microscope Lab goes back to not handed in, .* grade and your comments stay\.$/,
    );
  });

  it('the filter applies as it is tapped and counts what it shows', () => {
    picker();
    MGrade.filterAssessments(CID, 'all');
    MGrade.openFilterSheet(CID);
    // The phone lists assigned work only; the sample class also has a quiz not yet assigned.
    const total = getAssignedAssessments(CID).length;
    const rows = () => [...document.querySelectorAll('#m-grade-list .m-tg-row')].filter(c => !c.hidden).length;
    expect(rows()).toBe(total);
    MGrade.onFilterSegChange('gradedStatus', 'has-ungraded');
    const shown = [...document.querySelectorAll('#m-grade-list .m-tg-row')].filter(c => !c.hidden);
    expect(shown.length).toBeLessThan(total);
    // Kept, as Apply keeps it.
    expect(JSON.parse(localStorage.getItem('gb-grade-filters-' + CID)).gradedStatus).toBe('has-ungraded');
    // Tapped again, it lets go.
    MGrade.onFilterSegChange('gradedStatus', 'has-ungraded');
    expect(rows()).toBe(total);
    MGrade.doneFilterSheet();
  });
});
