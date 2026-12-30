/**
 * The phone's To Return numbers and words are the computer's (S1-F3,
 * docs/plans/student-page-build-plan.md S1: "counts agree across gradebook,
 * grader and phone for the same class").
 *
 * One class with drafts is counted twice: by the new gradebook's own read
 * (data-api/waiting.ts) and by the phone's Grade tab
 * (teacher-mobile/tab-grade.ts). With everyone on screen:
 * - the class's count is the phone's To Return count, and both are
 *   GradeState.draftsWaiting;
 * - each piece's drafts are that row's Return N on the phone, with the names
 *   and the question written out below;
 * - the phone's grading screen has Return ready on exactly the drafts;
 * - a Return N on the phone moves the computer's numbers by the same N.
 */
import './setup-mobile.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseHTML } from 'linkedom';
import { U, seedClass, clearClass } from './helpers/pin-save-paths.js';
import { draftsAmong, readWaiting } from '../data-api/waiting.ts';

const CID = U(1);
const AVA = U(11);
const BEN = U(12);
const CARA = U(13);
const DEV = U(14);
const ELI = U(15);
const FERN = U(16);
const ESSAY = U(31); // levels on two competencies
const QUIZ = U(32); // points, out of 10
const EXIT = U(34); // Complete/Incomplete
const TALK = U(37); // pair work: Ava and Ben are graded together
const BENCH = U(38); // a DIBELS benchmark
const QUESTION = U(41);
const PLAN = U(42);
const EVERYONE = [AVA, BEN, CARA, DEV, ELI, FERN];
const WORK = [ESSAY, QUIZ, EXIT, TALK, BENCH];
const HELD = { student_page_enabled: true, return_grades: 'on_return' };

function seed() {
  seedClass(CID, {
    students: [
      { id: AVA, firstName: 'Ava', lastName: 'Adams' },
      { id: BEN, firstName: 'Ben', lastName: 'Brown' },
      { id: CARA, firstName: 'Cara', lastName: 'Chen' },
      { id: DEV, firstName: 'Dev', lastName: 'Dhillon' },
      { id: ELI, firstName: 'Eli', lastName: 'Evans' },
      { id: FERN, firstName: 'Fern', lastName: 'Fox' },
    ],
    learningMaps: {
      subjects: [],
      sections: [
        { id: U(51), name: 'Question', tags: [{ id: QUESTION, label: 'Question', text: 'Ask questions' }] },
        { id: U(52), name: 'Plan', tags: [{ id: PLAN, label: 'Plan', text: 'Plan a test' }] },
      ],
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    },
    assessments: [
      { id: ESSAY, title: 'Essay', tagIds: [QUESTION, PLAN], date: '2026-10-10', type: 'summative' },
      { id: QUIZ, title: 'Quiz', scoreMode: 'points', maxPoints: 10, tagIds: [QUESTION], date: '2026-10-11' },
      { id: EXIT, title: 'Exit Ticket', scoreMode: 'complete', maxPoints: 1, tagIds: [QUESTION], date: '2026-10-13' },
      {
        id: TALK,
        title: 'Pair Talk',
        tagIds: [QUESTION],
        date: '2026-10-16',
        type: 'summative',
        collaboration: 'pair',
        pairs: [[AVA, BEN]],
      },
      { id: BENCH, title: 'Reading Benchmark', scoreMode: 'dibels', tagIds: [], date: '2026-10-17' },
    ],
    statuses: { [FERN + ':' + ESSAY]: 'NS', [FERN + ':' + QUIZ]: 'EXC', [ELI + ':' + QUIZ]: 'LATE' },
    courseConfigs: HELD,
  });
  // Drafts: five on the Essay (past three names), one on the Quiz, two on
  // the Exit Ticket, the pair's two, and a benchmark, which has no state.
  [AVA, BEN, CARA, DEV, ELI].forEach((sid, i) => Grader.setLevel(CID, sid, ESSAY, QUESTION, 1 + (i % 4), 0));
  Grader.setPoints(CID, ELI, QUIZ, 7);
  Grader.setMark(CID, CARA, EXIT, 'complete');
  Grader.setMark(CID, DEV, EXIT, 'incomplete');
  Grader.setLevel(CID, AVA, TALK, QUESTION, 3, 0);
  Grader.setDibels(CID, AVA, BENCH, 'boy', { orfWrc: 90 });
}

/* ── The computer ─────────────────────────────────────────────────────── */
function computer() {
  const { toReturn } = readWaiting(CID, EVERYONE, WORK);
  const drafts = Object.fromEntries(WORK.map(aid => [aid, [...draftsAmong(CID, aid, EVERYONE)].sort()]));
  return { total: toReturn.total, assessments: [...toReturn.assessments].sort(), drafts };
}

/* What each piece's row says on the phone: its count, its names, and the question before they are returned. */
const asks = (title, message, ok) => ({ title, message, ok, cancel: 'Cancel' });
const ROWS = {
  [ESSAY]: {
    ...{ n: 5, button: 'Return 5 Graded', mark: '5 drafts', names: 'Ava, Ben, Cara, Dev, Eli' },
    // Past three names the line counts the rest; the row lists them all.
    asks: asks('Return 5 Grades Now?', '5 drafts: Ava, Ben, Cara and 2 others can’t see them yet.', 'Return 5 Graded'),
  },
  [QUIZ]: {
    ...{ n: 1, button: 'Return 1 Graded', mark: '1 draft', names: 'Eli' },
    asks: asks('Return 1 Grade Now?', '1 draft: Eli can’t see it yet.', 'Return 1 Graded'),
  },
  [EXIT]: {
    ...{ n: 2, button: 'Return 2 Graded', mark: '2 drafts', names: 'Cara, Dev' },
    asks: asks('Return 2 Grades Now?', '2 drafts: Cara and Dev can’t see them yet.', 'Return 2 Graded'),
  },
  [TALK]: {
    ...{ n: 2, button: 'Return 2 Graded', mark: '2 drafts', names: 'Ava, Ben' },
    asks: asks('Return 2 Grades Now?', '2 drafts: Ava and Ben can’t see them yet.', 'Return 2 Graded'),
  },
};

/* ── The phone ──────────────────────────────────────────────────────── */
let stubDocument = null;
function page() {
  const dom = parseHTML(
    '<!DOCTYPE html><html><body><div id="m-nav-stack"></div>' +
      '<div id="m-sheet-backdrop" class="u-hidden"></div><div id="m-sheet-container"></div>' +
      '<div id="m-toast"></div></body></html>',
  );
  dom.window.HTMLElement.prototype.scrollTo = function () {};
  dom.window.HTMLElement.prototype.scrollIntoView = function () {};
  dom.window.HTMLElement.prototype.focus = function () {};
  globalThis.document = dom.document;
}
const stack = () => document.getElementById('m-nav-stack');
const text = el => el.textContent.replace(/\s+/g, ' ').trim();

function phone() {
  page();
  // html-safe: MGrade.renderPicker escapes names and text; a test page
  stack().innerHTML = MGrade.renderPicker(CID);
  MGrade.filterAssessments(CID, 'toreturn');
  const count = document.querySelector('.m-seg-btn[data-val="toreturn"] .m-seg-count');
  const out = { segment: count ? parseInt(count.textContent, 10) : 0, rows: {}, drafts: {} };
  Array.from(document.querySelectorAll('#m-grade-to-return .m-to-return-row')).forEach(row => {
    const aid = row.getAttribute('data-aid');
    const button = row.querySelector('[data-action="m-grade-return-all"]');
    MGrade.askReturnAll(CID, aid, button);
    const sheet = document.querySelector('#m-sheet-container .m-confirm-sheet');
    out.rows[aid] = {
      n: parseInt(text(button).replace('Return ', ''), 10),
      // What a screen reader hears for the button, less the work's name.
      button: button.getAttribute('aria-label').split(',')[0],
      mark: text(row.querySelector('.m-draft-mark')),
      names: text(row.querySelector('.m-to-return-names')),
      asks: {
        title: text(sheet.querySelector('#m-confirm-title')),
        message: text(sheet.querySelector('#m-confirm-text')),
        ok: text(sheet.querySelector('.m-confirm-ok')),
        cancel: text(sheet.querySelector('[data-action="m-sheet-cancel"]')),
      },
    };
    // The next question takes the sheet's place; nothing here waits for
    // this one to slide away.
  });
  // The grading screen: for whom Return and Next is ready, card by card.
  WORK.forEach(aid => {
    // html-safe: MGrade.renderSwiper escapes names and text; a test page
    stack().innerHTML = MGrade.renderSwiper(CID, aid);
    MGrade.setupSwiper(CID, aid);
    const cards = Array.from(document.querySelectorAll('.m-swiper-card'));
    out.drafts[aid] = [];
    cards.forEach((card, i) => {
      MGrade.jumpToStudent(i, true);
      const ready = document.querySelector('#m-grade-return-act .m-grade-return-btn');
      if (!ready || ready.hasAttribute('disabled')) return;
      // A pair's card stands for both partners.
      const unit = MGrade.moreContext().unit;
      (unit.view ? unit.view.members : [card.getAttribute('data-sid')]).forEach(sid => out.drafts[aid].push(sid));
    });
    out.drafts[aid].sort();
  });
  return out;
}

beforeEach(() => {
  stubDocument = globalThis.document;
  // The clock only.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-10T18:00:00.000Z'));
  localStorage.clear();
  seed();
});
afterEach(() => {
  vi.useRealTimers();
  globalThis.document = stubDocument;
  clearClass(CID);
  localStorage.clear();
});

describe('the phone’s To Return and the computer agree', () => {
  it('on the count, on each assessment’s N and names, and on the question', () => {
    const desk = computer();
    const hand = phone();

    // The class's count, three ways.
    expect(desk.total).toBe(10);
    expect(hand.segment).toBe(10);
    expect(GradeState.draftsWaiting(CID)).toBe(10);

    // The same assessments have something to return; a benchmark never does.
    expect(desk.assessments).toEqual([ESSAY, QUIZ, EXIT, TALK].sort());
    expect(hand.rows).toEqual(ROWS);
    Object.keys(ROWS).forEach(aid => {
      expect(desk.drafts[aid].length, aid).toBe(ROWS[aid].n);
      expect(GradeState.draftsIn(CID, aid, EVERYONE).length, aid).toBe(ROWS[aid].n);
    });
  });

  it('on which grades are drafts: Return and Next is ready on the phone for each draft the computer marks', () => {
    const desk = computer();
    const hand = phone();
    const drafts = {
      [ESSAY]: [AVA, BEN, CARA, DEV, ELI],
      [QUIZ]: [ELI],
      [EXIT]: [CARA, DEV],
      [TALK]: [AVA, BEN],
      [BENCH]: [],
    };
    expect(hand.drafts).toEqual(drafts);
    expect(desk.drafts).toEqual(drafts);
    WORK.forEach(aid => expect(GradeState.draftsIn(CID, aid, EVERYONE).sort(), aid).toEqual(drafts[aid]));
  });

  it('after a Return N on the phone, by the same N', () => {
    const before = computer();
    page();
    // html-safe: MGrade.renderPicker escapes names and text; a test page
    stack().innerHTML = MGrade.renderPicker(CID);
    MGrade.filterAssessments(CID, 'toreturn');
    MGrade.askReturnAll(CID, ESSAY, null);
    document.querySelector('#m-sheet-container .m-confirm-ok').onclick();
    const count = document.querySelector('.m-seg-btn[data-val="toreturn"] .m-seg-count');
    expect(parseInt(count.textContent, 10)).toBe(5);

    const after = computer();
    expect(after.total).toBe(5);
    expect(after.assessments).toEqual([QUIZ, EXIT, TALK].sort());
    expect(after.drafts).toEqual({ ...before.drafts, [ESSAY]: [] });
    expect(GradeState.draftsWaiting(CID)).toBe(5);
  });
});
