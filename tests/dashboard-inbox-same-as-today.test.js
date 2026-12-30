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
import { readCovered } from '../data-api/covered.ts';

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
