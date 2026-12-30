/**
 * The new Class Settings (features/class-settings/) against today's Details tab (teacher/cm-dispatch.ts,
 * cm-edit-actions.ts): the same typing leaves the same class stored. It goes when the old page does.
 */
import './setup.js';
import { beforeEach, expect, it } from 'vitest';
import { readAssessmentCount, readAssessments } from '../data-api/assessments.ts';
import { readClassDetails, readClassesIn, saveClassDetail } from '../data-api/classDetails.ts';

const CID = 'c1';
const CLASS = {
  id: CID,
  name: 'Science 8',
  block: 'A',
  gradeLevel: '8',
  description: 'Room 204',
  lateWorkPolicy: 'A week.',
};

beforeEach(() => {});

/** The class as `save` leaves it, in memory and on the device: the two must agree. */
function storedAfter(save) {
  saveCourses({ [CID]: { ...CLASS } });
  save();
  const kept = JSON.parse(localStorage.getItem('gb-courses'))[CID];
  expect(kept).toEqual(COURSES[CID]);
  return kept;
}

it('puts the name and the block where a student’s page and a report read them, and touches no other setting', () => {
  const stored = storedAfter(() => {
    saveClassDetail(CID, 'name', 'Science 9');
    saveClassDetail(CID, 'block', 'b');
  });
  // course.name and course.block: student_submit.page, and shared/report-blocks.ts.
  expect(stored).toEqual({ ...CLASS, name: 'Science 9', block: 'B' });
  expect(readClassDetails(CID)).toMatchObject({ name: 'Science 9', block: 'B', blockLabel: 'Block B' });
});

it('counts drafts in the header’s line, as today’s getAssessments(cid).length does', () => {
  saveCourses({ [CID]: { ...CLASS } });
  saveAssessments(CID, [
    { id: 'a1', title: 'Lab', type: 'summative', tagIds: [] },
    { id: 'a2', title: 'Quiz', type: 'formative', tagIds: [], isDraft: true },
  ]);
  expect(readAssessmentCount(CID)).toBe(getAssessments(CID).length);
  expect([readAssessmentCount(CID), readAssessments(CID).length]).toEqual([2, 1]);
});

it('reads the picked class, then the others not yet read, even once this device is full, as today’s page does', async () => {
  saveCourses({ [CID]: { ...CLASS }, c2: { ...CLASS, id: 'c2' }, c3: { ...CLASS, id: 'c3' } });
  const before = { isClassLoaded, loadClass };
  const read = [];
  isClassLoaded = id => read.includes(id);
  loadClass = async id => (_preloadFull = read.push(id) > 0);
  await readClassesIn('c2');
  expect(read).toEqual(['c2', 'c3']);
  _preloadFull = false;
  Object.assign(window, before);
});
