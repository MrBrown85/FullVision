/**
 * The new Dashboard's cards (data-api/work.ts, data-api/glance.ts, features/dashboard/model) against today's top bar
 * (teacher/dash-overview.ts, dash-insights.ts) on Demo Mode's class: every number, grade and word the same, in all three
 * grading styles; and on classes fast-check makes up (tests/helpers/dashboard-classes.js; FC_RUNS sets how many). It goes when the old page does.
 */
import { runInThisContext } from 'node:vm';
import './setup.js';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { appSource } from './helpers/app-source.js';
import { newBankIndex } from './helpers/bc-bank-fixture.js';
import { noteChoice } from '../data-api/changes.ts';
import { readWaiting } from '../data-api/waiting.ts';
import { readWorkSummary } from '../data-api/work.ts';

const CID = 'sci8';
const wasDemo = window.isDemoMode;
const ids = () => getStudents(CID).map(({ id }) => id);

beforeAll(() => runInThisContext(appSource('shared/seed-data.js')));
/** Demo Mode's class as it comes: nothing left of the test, or the made-up class, before. */
function startOver() {
  Object.keys(COURSES).forEach(cid => _clearCourseLocalState(cid));
  localStorage.clear();
  seedIfNeeded();
  setStudentPageSwitch(CID, true, 'on_return');
}
beforeEach(() => {
  window.isDemoMode = () => true;
  CURRICULUM_INDEX = newBankIndex(['SCI8']);
  startOver();
  // Late morning in BC. Today's page counts "Oldest 11 Days" by the UTC date, so work sent or read after 4 pm can say a
  // day less than it should there; this one goes by the class's own days (its own test is below).
  sendAt(at => at.slice(0, 10) + 'T18:00:00Z');
});
afterAll(() => {
  _clearCourseLocalState(CID);
  localStorage.clear();
  window.isDemoMode = wasDemo;
});

/** Send Work on, and every piece of work sent when `when` says. */
function sendAt(when, isOn = true) {
  const work = getCourseSubmissions(CID);
  work.course.send_work = isOn;
  for (const sub of work.submissions) if (sub.sent_at) sub.sent_at = when(sub.sent_at);
  saveDemoStudentWork(CID, work);
}

it('counts To Grade as the Gradebook does (C7)', () => {
  const work = getAssignedAssessments(CID).map(({ id }) => id);
  noteChoice();
  expect(readWorkSummary(CID).toGrade).toBe(readWaiting(CID, ids(), work).toGrade.total);
});

it('never starts grading on a quiz, which the Grader doesn’t open (C10)', () => {
  const { assessmentId: newest } = readWorkSummary(CID).start;
  const waiting = Object.fromEntries(GraderWork.workCounts(CID, newest).ids.tograde.map(sid => [sid, true]));
  const quiz = {
    ...{ waiting, assessing: {}, sids: Object.keys(waiting), sent: 1 },
    ...{ toAssess: 0, at: '', from: '' },
  };
  const { work } = GraderQuiz;
  const asQuiz = vi
    .spyOn(GraderQuiz, 'work')
    .mockImplementation((cid, aid) => (aid === newest ? quiz : work(cid, aid)));
  noteChoice();
  expect(GraderWork.workCounts(CID, newest).tograde).toBeGreaterThan(0);
  const { start } = readWorkSummary(CID);
  asQuiz.mockRestore();
  expect(start.assessmentId).not.toBe(newest);
});

it('counts questions only with Reflect on Feedback on (C8)', () => {
  const counted = isOn => {
    saveCourseConfig(CID, { ...getCourseConfig(CID), reflect_on_feedback: isOn });
    noteChoice();
    return readWorkSummary(CID).questions;
  };
  expect(counted(true)).toBeGreaterThan(0);
  expect(counted(false)).toBe(0);
});

it('counts the days work has waited by the class’s days, not UTC’s (C8)', () => {
  // 8 pm in BC, seven days ago: already the next day in UTC, so today's page says six.
  const sent = new Date(Date.parse(courseToday(CID)) - 7 * 86400000 + 27 * 3600000).toISOString();
  sendAt(() => sent);
  noteChoice();
  expect(readWorkSummary(CID).oldestDays).toBe(7);
});
