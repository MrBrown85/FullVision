/**
 * Generate on the new Write Comments (features/reporting/model/act.ts) against today's page, really pressed
 * (teacher/report-questionnaire.ts): every student of three made-up classes, in two reports, twice each. The engine is
 * the same one, so a different word means the page gave it something else: a mark, a habit, a class line, the classmates'
 * comments, last report's sentences or the press. It goes when the old page does.
 */
import './setup.js';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { noteChoice } from '../data-api/changes.ts';
import { loadCommentEngine } from '../data-api/commentEngine.ts';
import { approve, generate } from '../features/reporting/model/act.ts';
import { readDesk } from '../features/reporting/model/desk.ts';
import { generated } from '../features/reporting/model/generate.ts';
import { dropClasses, seedClasses, TODAY } from './helpers/comment-engine-classes.js';

const RQ = ReportQuestionnaire;
const old = { document: globalThis.document, toast: globalThis.showUndoToast, today: globalThis.courseToday };
let els = {};
let cids = [];

beforeAll(async () => {
  vi.useFakeTimers({ now: new Date(`${TODAY}T19:00:00Z`), toFake: ['Date'] });
  await loadCommentEngine();
  const list = { add() {}, remove() {} };
  globalThis.document = {
    getElementById: id => els[id] ?? null,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: () => ({ style: {}, classList: list }),
    body: { classList: list },
  };
  globalThis.showUndoToast = () => {};
});
beforeEach(() => {
  localStorage.clear();
  cids = seedClasses();
});
afterAll(async () => {
  dropClasses();
  await new Promise(done => setTimeout(done, 400));
  vi.useRealTimers();
  globalThis.document = old.document;
  globalThis.showUndoToast = old.toast;
  globalThis.courseToday = old.today;
});

/** Presses Generate on today's page twice, and gives the comment after each. */
function pressedToday(cid, sid, report) {
  setActiveTerm(cid, report);
  const at = { cid, term: `term-${report}`, sid };
  const box = { value: '', dataset: at, style: {}, scrollHeight: 0, focus() {}, select() {}, setSelectionRange() {} };
  els = { 'tq-narrative': box, 'report-period': { value: `Report ${report}`, options: [] } };
  RQ.configure({ activeCourse: cid, renderReports: () => {} });
  RQ.tqStudentIndex = RQ.getTqStudents().findIndex(({ id }) => id === sid);
  RQ.renderTermQuestionnaire(cid);
  return [1, 2].map(() => {
    RQ.tqGenerate();
    return box.value;
  });
}

function pressedHere(place) {
  return [1, 2].map(() => {
    generate(readDesk(place));
    return readDesk(place).words;
  });
}

it('writes what today’s page writes, for every student', () => {
  const wrote = [];
  const counted = new Set();
  for (const cid of cids)
    for (const report of [1, 2])
      for (const { id: studentId } of getStudents(cid)) {
        const place = { classId: cid, studentId, report };
        const before = structuredClone(_cache.termRatings[cid][studentId]);
        const today = pressedToday(cid, studentId, report);
        _cache.termRatings[cid][studentId] = before;
        setActiveTerm(cid, null); // so the report's own last day is the page's to find
        noteChoice();
        // Today's page counts a student's presses over all reports, and the new one over each, so a first draft is the
        // same whatever was open before it.
        if (counted.has(studentId)) [1, 2].forEach(() => generated(readDesk(place)));
        const here = pressedHere(place);
        expect({ studentId, report, here }).toEqual({ studentId, report, here: today });
        wrote.push(...here.filter(Boolean));
        if (report === 1 && here[0]) counted.add(studentId);
        if (report === 1) approve(place);
      }
  expect(new Set(wrote).size).toBeGreaterThan(100);
});
