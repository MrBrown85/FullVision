/**
 * The new Dashboard's cards (data-api/work.ts, data-api/glance.ts, features/dashboard/model) against today's top bar
 * (teacher/dash-overview.ts, dash-insights.ts) on Demo Mode's class: every number, grade and word the same, in all three
 * grading styles. It goes when the old page does.
 */
import { runInThisContext } from 'node:vm';
import './setup.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { parseHTML } from 'linkedom';
import { appSource } from './helpers/app-source.js';
import { newBankIndex } from './helpers/bc-bank-fixture.js';
import { noteChoice } from '../data-api/changes.ts';
import { readWaiting } from '../data-api/waiting.ts';
import { readWorkSummary } from '../data-api/work.ts';
import { readDashboard } from '../features/dashboard/model/dashboard.ts';

const CID = 'sci8';
const wasDemo = window.isDemoMode;
const ids = () => getStudents(CID).map(({ id }) => id);

beforeAll(() => runInThisContext(appSource('shared/seed-data.js')));
beforeEach(() => {
  window.isDemoMode = () => true;
  Object.keys(COURSES).forEach(cid => _clearCourseLocalState(cid));
  localStorage.clear();
  CURRICULUM_INDEX = newBankIndex(['SCI8']);
  seedIfNeeded();
  setStudentPageSwitch(CID, true, 'on_return');
  // Late morning in BC, where today's page and this one agree on the day.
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

/** Today's cards, as they are drawn. */
function todays() {
  const students = getStudents(CID);
  const levels = students.map(({ id }) => getOverallProficiency(CID, id)).filter(level => level > 0);
  const classAvg = levels.length ? levels.reduce((sum, level) => sum + level, 0) / levels.length : 0;
  const missing = DashInsights.missingItems(CID, students);
  const html = DashOverview.glanceHtml({ cid: CID, allStudents: students, classAvg, missing });
  const { document } = parseHTML(`<main>${html}</main>`);
  const card = name => {
    const el = document.querySelector('.dash-glance-' + name);
    if (!el) return null;
    const word = el.querySelector('.dash-glance-word');
    const value = el.querySelector('.dash-glance-value').textContent;
    return {
      value: value.slice(0, value.length - (word?.textContent.length ?? 0)),
      word: word && [word.textContent, Number(/--score-(\d)/.exec(word.getAttribute('style'))[1])],
      line: el.querySelector('.dash-glance-sub')?.textContent ?? '',
      spoken: (el.getAttribute('aria-label') ?? '').split(':')[0],
      isOld: !!el.querySelector('.dash-glance-old'),
    };
  };
  return [card('avg'), card('tograde'), card('missing')];
}

function rebuilt() {
  noteChoice();
  const { average, toGrade, missingLate } = readDashboard(CID);
  const card = says =>
    says && {
      value: says.value,
      word: says.word ? [says.word, says.level] : null,
      line: says.notes.map(({ count, words }) => (count === null ? words : `${count} ${words}`)).join(' · '),
      spoken: says.spoken.split(':')[0],
      isOld: says.notes.some(({ isOld }) => isOld),
    };
  return [card(average), card(toGrade), card(missingLate)];
}

const same = () => {
  const now = rebuilt();
  expect(now).toEqual(todays());
  return now;
};

describe.each(['proficiency', 'letter', 'both'])('in a %s class', style => {
  beforeEach(() => updateCourse(CID, { gradingSystem: style }));

  it('says what today’s cards say, before and after the work is graded (C2 C7 C8 C9 C11 C12)', () => {
    const [average, toGrade, missing] = same();
    expect([average.value, Number(toGrade.value) > 0, Number(missing.value) > 0]).toEqual([
      expect.stringMatching(/\d/),
      true,
      true,
    ]);
    expect(Boolean(average.word)).toBe(style !== 'letter');
    getAssessments(CID).forEach(({ id }) =>
      GraderWork.workCounts(CID, id, ids()).ids.tograde.forEach(sid => Grader.setOverallComment(CID, sid, id, 'Seen.')),
    );
    expect(same()[1].value).not.toBe(toGrade.value);
    getAssessments(CID).forEach(({ id }) => Grader.returnGrades(CID, id, ids()));
    same();
  });

  it('says what today’s say of a class with no scores, no students or no Send Work (C1 A17)', () => {
    sendAt(at => at, false);
    expect(same()[1]).toBe(null);
    _clearCourseLocalState(CID);
    COURSES[CID] = { id: CID, name: 'New', gradingSystem: style };
    expect(same().map(card => card?.line)).toEqual(['No scores yet.', undefined, 'Nothing is missing or late.']);
  });
});

it('counts To Grade as the Gradebook does (C7)', () => {
  const work = getAssignedAssessments(CID).map(({ id }) => id);
  noteChoice();
  expect(readWorkSummary(CID).toGrade).toBe(readWaiting(CID, ids(), work).toGrade.total);
});

it('counts a cell as Missing only once it is marked so, whatever its due day (C11)', () => {
  const piece = getAssignedAssessments(CID).find(a => a.dueDate && a.dueDate < courseToday(CID));
  const [sid] = ids();
  clearScore(CID, sid, piece.id);
  setAssignmentStatus(CID, sid, piece.id, null);
  const before = Number(same()[2].value);
  setAssignmentStatus(CID, sid, piece.id, 'NS');
  expect(Number(same()[2].value)).toBe(before + 1);
});

it('counts the days work has waited by the class’s days, not UTC’s (C8)', () => {
  // 8 pm in BC, seven days ago: already the next day in UTC, so today's page says six.
  const sent = new Date(Date.parse(courseToday(CID)) - 7 * 86400000 + 27 * 3600000).toISOString();
  sendAt(() => sent);
  noteChoice();
  expect(readWorkSummary(CID).oldestDays).toBe(7);
});

it('starts on the work that has waited longest, and the student who sent it first (C10)', () => {
  const waiting = getAssessments(CID).filter(
    ({ id }) => GraderWork.workCounts(CID, id).tograde && !GraderQuiz.work(CID, id),
  );
  const [piece] = waiting;
  const [first] = GraderWork.workCounts(CID, piece.id).ids.tograde.slice(-1);
  const work = getCourseSubmissions(CID);
  const theirs = work.submissions.find(s => s.enrollment_id === first && s.assessment_id === piece.id);
  theirs.sent_at = '2026-09-10T18:00:00Z';
  saveDemoStudentWork(CID, work);
  noteChoice();
  const { start } = readWorkSummary(CID);
  expect([start.assessmentId, start.studentIds[0]]).toEqual([piece.id, first]);
  expect([...start.studentIds].sort()).toEqual([...GraderWork.workCounts(CID, piece.id).ids.tograde].sort());
});
