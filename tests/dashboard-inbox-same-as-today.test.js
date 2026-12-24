/**
 * The new Dashboard's Inbox (data-api/inbox.ts, rollCall.ts) against today's (teacher/dash-inbox-queue.ts,
 * dash-inbox-rollcall.ts, dash-inbox-drop.ts) on Demo Mode's class: the same stacks in the same order, the same students
 * in each, the same piles, and the same mark on every student in Roll Call. It goes when the old page does.
 */
import { runInThisContext } from 'node:vm';
import './setup.js';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { appSource } from './helpers/app-source.js';
import { newBankIndex } from './helpers/bc-bank-fixture.js';
import { noteChoice } from '../data-api/changes.ts';
import { readInbox, readOpenStack } from '../data-api/inbox.ts';
import { readCovered } from '../data-api/covered.ts';
import { markOnPaper, readRollAssessments, readRollCall } from '../data-api/rollCall.ts';
import { rollName } from '../features/dashboard/model/rollCall.ts';
import { DashInboxDrop } from '../teacher/dash-inbox-drop.ts';
import { DashInboxQueue } from '../teacher/dash-inbox-queue.ts';
import { DashInboxRollCall } from '../teacher/dash-inbox-rollcall.ts';

const CID = 'sci8';
const wasDemo = window.isDemoMode;
beforeAll(() => runInThisContext(appSource('shared/seed-data.js')));
beforeEach(() => {
  window.isDemoMode = () => true;
  CURRICULUM_INDEX = newBankIndex(['SCI8']);
  Object.keys(COURSES).forEach(cid => _clearCourseLocalState(cid));
  localStorage.clear();
  seedIfNeeded();
  setStudentPageSwitch(CID, true, 'on_return');
  const work = getCourseSubmissions(CID);
  work.course.send_work = true;
  saveDemoStudentWork(CID, work);
  setActiveTerm(CID, null);
  noteChoice();
});
afterAll(() => {
  _clearCourseLocalState(CID);
  localStorage.clear();
  window.isDemoMode = wasDemo;
});

const ids = () => getStudents(CID).map(({ id }) => id);

function sameInbox() {
  noteChoice();
  const [now, before] = [readInbox(CID), DashInboxQueue.build(CID, {})];
  const stackOf = ({ aid, title, tograde, late, quiz }) => [aid, title, tograde, late, quiz ? quiz.toAssess : null];
  expect(now.stacks.map(s => [s.assessmentId, s.title, s.toGrade, s.isLate, s.quiz?.toAssess ?? null])).toEqual(
    before.stacks.map(stackOf),
  );
  expect(now.stacks.filter(({ quiz }) => !quiz).map(s => [s.assessmentId, s.studentIds])).toEqual(
    DashInboxQueue.order(CID).map(({ aid, studentIds }) => [aid, studentIds]),
  );
  expect(now.piles.map(p => [p.assessmentId, p.title, p.toReturn])).toEqual(
    before.returns.map(({ aid, title, toreturn }) => [aid, title, toreturn]),
  );
  for (const { aid } of before.stacks.filter(({ quiz }) => !quiz)) {
    const [mine, theirs] = [readOpenStack(CID, aid), DashInboxQueue.open(CID, aid)];
    expect(mine.pieces.map(p => [p.studentId, p.pages, p.isLate])).toEqual(
      theirs.items.map(({ sid, pages, late }) => [sid, pages, late]),
    );
    expect(mine.notIn).toEqual(theirs.notIn.map(({ sid }) => sid));
  }
  return now;
}

it('holds the stacks and piles today’s does, before and after grading and returning (F1 F2 F4 F8 G3 G6 H1 K4)', () => {
  const { stacks } = sameInbox();
  expect(stacks.length).toBeGreaterThan(2);
  expect(stacks.reduce((sum, { toGrade }) => sum + toGrade, 0)).toBe(GraderWork.classWorkCounts(CID, ids()).tograde);
  const { assessmentId, studentIds } = stacks.find(({ quiz }) => !quiz);
  studentIds.forEach(sid => Grader.setOverallComment(CID, sid, assessmentId, 'Seen.'));
  expect(sameInbox().piles.map(pile => pile.assessmentId)).toContain(assessmentId);
  Grader.returnGrades(CID, assessmentId, ids());
  sameInbox();
});

it('offers the assessments today’s does to add work to (N1)', () => {
  const taking = readInbox(CID).taking.map(({ assessmentId }) => assessmentId);
  expect(taking.length).toBeGreaterThan(1);
  expect(taking).toEqual(DashInboxDrop.choices(CID, 99).map(({ aid }) => aid));
});

it('marks every student as today’s Roll Call does, and moves one handed in on paper (L1 L4 L6 L10)', async () => {
  const MARK = { tograde: 'toGrade', returned: 'returned', notin: 'notIn', in: 'plain' };
  const names = new Map(getStudents(CID).map(student => [student.id, displayName(student)]));
  const same = aid => {
    noteChoice();
    const now = readRollCall(CID, aid).map(student => rollName(student, id => names.get(id)));
    const before = DashInboxRollCall.model(CID, aid).students;
    expect(now.map(({ id, mark, spoken }) => [id, mark, spoken])).toEqual(
      before.map(({ sid, mark, said }) => [sid, MARK[mark], said]),
    );
    return now;
  };
  const list = readRollAssessments(CID);
  expect(list.map(({ id, toGrade }) => [id, toGrade])).toEqual(
    DashInboxRollCall.pieces(CID).map(({ aid, toGrade }) => [aid, toGrade]),
  );
  list.forEach(({ id }) => same(id));
  const { id: aid } = list.find(({ toGrade }) => toGrade);
  const away = same(aid).find(({ mark }) => mark === 'notIn');
  await markOnPaper(CID, aid, away.id);
  expect(same(aid).find(({ id }) => id === away.id)).toMatchObject({ mark: 'toGrade' });
});

it('counts what the work has covered, and who is where, as today’s does (R1 R3 R7)', () => {
  const rows = readCovered(CID, 'year').flatMap(folder => folder.rows);
  expect(rows.some(({ count }) => count)).toBe(true);
  for (const { id, count, bands } of rows) {
    const { tags } = getSections(CID).find(section => section.id === id);
    const carries = ({ tagIds = [] }) => tags.some(tag => tagIds.includes(tag.id));
    expect(count).toBe(getAssignedAssessments(CID).filter(carries).length);
    if (count)
      expect(bands.map(({ students }) => students)).toEqual(
        competencyDistribution(CID, readRollOrder(), { sectionId: id }).bands.map(band => band.ids),
      );
  }
});
const readRollOrder = () => sortStudents([...getStudents(CID)], 'lastName', CID).map(({ id }) => id);
