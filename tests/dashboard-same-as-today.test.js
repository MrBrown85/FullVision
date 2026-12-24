/**
 * The new Dashboard's cards (data-api/work.ts, data-api/glance.ts, features/dashboard/model) against today's top bar
 * (teacher/dash-overview.ts, dash-insights.ts) on Demo Mode's class: every number, grade and word the same, in all three
 * grading styles; and on classes fast-check makes up (FC_RUNS sets how many). It goes when the old page does.
 */
import { runInThisContext } from 'node:vm';
import './setup.js';
import * as fc from 'fast-check';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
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
      // It says so under a real grade too, in a Both class whose only marks are Missing. This one doesn't.
      line: value.startsWith('—') || name !== 'avg' ? (el.querySelector('.dash-glance-sub')?.textContent ?? '') : '',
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

/* What a class may hold: two or three students, one of them withdrawn; a category that counts for nothing; a level set by
   the teacher over the marks; a draft, and a pair; and work sent in on pieces that are there and on one that was
   deleted. */
const cell = fc.record({
  score: fc.option(fc.integer({ min: 1, max: 4 }), { freq: 1 }),
  mod: fc.constantFrom(-1, 0, 1),
  status: fc.constantFrom(null, null, null, 'NS', 'EXC', 'LATE'),
  hasNewComment: fc.constantFrom(false, false, false, true), // not returned yet
  // Days and minutes before late morning today, and whether the teacher added it.
  sent: fc.option(fc.record({ days: fc.nat(20), minutes: fc.nat(2), isAdded: fc.boolean(), isDated: fc.boolean() })),
});
const madeUp = fc.record({
  gradingSystem: fc.constantFrom('proficiency', 'letter', 'both'),
  weights: fc.constantFrom([0, 100], [50, 50], [0, 0]),
  cells: fc.array(fc.array(cell, { minLength: 4, maxLength: 4 }), { minLength: 1, maxLength: 3 }),
  hasWithdrawn: fc.boolean(),
  override: fc.option(fc.integer({ min: 1, max: 4 })),
  hasDraft: fc.boolean(),
  hasPair: fc.boolean(),
});
const PIECES = ['p0', 'p1', 'p2', 'gone'];

function make({ gradingSystem, weights, cells, hasWithdrawn, override, hasDraft, hasPair }) {
  startOver();
  updateCourse(CID, { gradingSystem });
  const { id: tagId, sectionId = getSections(CID)[0].id } = getAllTags(CID)[0];
  const each = find => cells.flatMap((row, s) => row.flatMap((one, i) => find(one, `s${s}`, PIECES[i], i)));
  _cache.students[CID] = cells.map((_, s) => ({ id: `s${s}`, firstName: 'Student', lastName: `N${s}` }));
  _cache.categories[CID] = weights.map((weight, i) => ({
    id: `c${i}`,
    name: `Category ${i}`,
    weight,
    displayOrder: i,
  }));
  _cache.assessments[CID] = PIECES.slice(0, 3).map((id, i) => ({
    ...{ id, title: `Work ${2 - i}`, date: '2026-10-01', scoreMode: 'proficiency' },
    ...{ tagIds: [tagId], categoryId: `c${i % 2}`, isDraft: hasDraft && i === 2 },
    ...(hasPair && i === 1 && cells.length > 1 ? { collaboration: 'pair', pairs: [['s0', 's1']] } : {}),
  }));
  _cache.statuses[CID] = Object.fromEntries(
    each(({ status }, sid, aid) => (status && aid !== 'gone' ? [[`${sid}:${aid}`, status]] : [])),
  );
  _cache.scores[CID] = Object.fromEntries(
    cells.map((row, s) => [
      `s${s}`,
      row.flatMap(({ score, mod }, i) =>
        score && i < 3
          ? [{ assessmentId: PIECES[i], tagId, score, mod: normalizeScoreMod(score, mod), date: '2026-10-01' }]
          : [],
      ),
    ]),
  );
  saveOverrides(CID, override ? { s0: { [sectionId]: { level: override, reason: 'Seen in class.' } } } : {});
  const noon = Date.parse(courseToday(CID) + 'T18:00:00Z');
  const submissions = each(({ sent }, enrollment_id, assessment_id, i) => {
    if (!sent) return [];
    const at = new Date(noon - sent.days * 86400000 - sent.minutes * 60000).toISOString();
    const by = sent.isAdded ? 'teacher' : 'student';
    const times = sent.isDated ? { sent_at: at } : { created_at: at };
    return [
      {
        id: `${enrollment_id}-${i}`,
        enrollment_id,
        assessment_id,
        version: 1,
        state: 'sent',
        sent_by: by,
        files: [],
        ...times,
      },
    ];
  });
  const assessments = PIECES.map(id => ({ id, students_send: 'photos' }));
  saveDemoStudentWork(CID, { course: { send_work: true }, assessments, submissions });
  each(({ hasNewComment }, sid, aid) => {
    if (hasNewComment && aid !== 'gone') Grader.setOverallComment(CID, sid, aid, 'Seen.');
    return [];
  });
  if (hasWithdrawn && cells.length > 1) withdrawStudent(CID, 's1');
}

it('says what today’s cards say of any class, and starts grading where they do (C2 C8 C10 C11 C12)', async () => {
  let withWork = 0;
  const numRuns = Number(process.env.FC_RUNS) || 300;
  await fc.assert(
    fc.asyncProperty(madeUp, async made => {
      make(made);
      await null; // what today's page has read is dropped at the end of a turn
      same();
      const [first] = DashInboxQueue.order(CID);
      withWork += Number(Boolean(first));
      expect(readWorkSummary(CID).start).toEqual(
        first ? { assessmentId: first.aid, studentIds: first.studentIds } : null,
      );
    }),
    { numRuns },
  );
  // It compares nothing in a class with no work to grade.
  expect(withWork).toBeGreaterThan(numRuns / 2);
}, 60_000);

/** Three pieces' worth of work to grade: `sent` is who sent what, and when. */
function sendIn(pieces, sent) {
  make({ gradingSystem: 'proficiency', weights: [50, 50], cells: [[], [], []], hasWithdrawn: false, override: null });
  _cache.assessments[CID] = pieces.map(piece => ({
    date: '2026-10-01',
    scoreMode: 'proficiency',
    tagIds: [],
    ...piece,
  }));
  const assessments = pieces.map(({ id }) => ({ id, students_send: 'photos', group_work: 'group' }));
  const submissions = sent.map(([enrollment_id, assessment_id, sent_at]) => ({
    ...{ id: enrollment_id + assessment_id, enrollment_id, assessment_id, sent_at },
    ...{ version: 1, state: 'sent', sent_by: 'student', files: [] },
  }));
  saveDemoStudentWork(CID, { course: { send_work: true }, assessments, submissions });
}
function sameStart(expected) {
  noteChoice();
  const [{ aid, studentIds }] = DashInboxQueue.order(CID);
  expect([aid, studentIds]).toEqual(expected);
  expect(readWorkSummary(CID).start).toEqual({ assessmentId: aid, studentIds });
}

it('says Groups only when all of it is group work, and counts work sent in again (C8)', async () => {
  const pair = { collaboration: 'pair', pairs: [['s0', 's1']] };
  sendIn(
    [
      { id: 'zoo', title: 'Zoo', ...pair },
      { id: 'essay', title: 'Essay' },
    ],
    [
      ['s0', 'zoo', '2026-12-01T18:00:00Z'],
      ['s1', 'zoo', '2026-12-01T18:00:00Z'],
    ],
  );
  await null;
  expect(readWorkSummary(CID)).toMatchObject({ toGrade: 1, groups: 1, revised: 0 });
  expect(same()[1].line).toMatch(/^1 Group · 0 Not Returned/);
  Grader.setOverallComment(CID, 's2', 'essay', 'Seen.');
  Grader.returnGrades(CID, 'essay', ['s2']);
  const asks = { what_to_fix: 'Add a reason.', revise_by: '2027-06-01', criterion_ids: [] };
  expect((await Grader.returnForRevision(CID, 's2', 'essay', asks, 'ask')).result).toBe('made');
  // A minute on, as no student can send it in the moment it was returned: that would count as the one returned.
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 60000 });
  sendStudentRevision(CID, 's2', 'essay', [{ path: 'a.jpg', thumb_path: 'a-thumb.jpg' }], 'Done.', 's2');
  vi.useRealTimers();
  await null;
  noteChoice();
  expect(readWorkSummary(CID)).toMatchObject({ toGrade: 2, groups: 1, revised: 1 });
  expect(same()[1].line).toMatch(/^1 Revised · 0 Not Returned/);
});

it('goes by title past a group whose only sender is graded already, as today’s does (C10)', async () => {
  const group = { collaboration: 'pair', pairs: [['s0', 's1']], gradedSeparately: ['s0'] };
  sendIn(
    [
      { id: 'art', title: 'Art Group', ...group },
      { id: 'essay', title: 'Essay' },
    ],
    [
      ['s0', 'art', '2026-12-01T18:00:00Z'],
      ['s2', 'essay', '2026-12-20T18:00:00Z'],
    ],
  );
  Grader.setOverallComment(CID, 's0', 'art', 'Seen.');
  await null;
  expect(GraderWork.workCounts(CID, 'art').ids.tograde).toEqual(['s1']);
  sameStart(['art', ['s1']]);
});

it('keeps the class list’s order for work sent at the same moment (C10)', async () => {
  const at = '2026-12-20T18:00:00Z';
  sendIn(
    [{ id: 'essay', title: 'Essay' }],
    ['s0', 's1', 's2'].map(sid => [sid, 'essay', at]),
  );
  _cache.students[CID] = ['s2', 's0', 's1'].map(id => ({ id, firstName: 'Student', lastName: `N${id}` }));
  await null;
  sameStart(['essay', ['s2', 's0', 's1']]);
});
