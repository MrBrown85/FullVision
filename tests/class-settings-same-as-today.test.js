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
/** The box today's page saves each from. */
const BOXES = {
  name: 'cmUpdateName',
  grade: 'cmUpdateGrade',
  block: 'cmBlockOtherBlur',
  description: 'cmUpdateDesc',
  lateWork: 'cmLateWorkPolicy',
};

beforeEach(() => {
  DashClassManager.resetState();
  DashClassManager.configure({ activeCourse: CID, onRender() {}, onCourseChange() {} });
});

/** The class as `save` leaves it, in memory and on the device: the two must agree. */
function storedAfter(save) {
  saveCourses({ [CID]: { ...CLASS } });
  save();
  const kept = JSON.parse(localStorage.getItem('gb-courses'))[CID];
  expect(kept).toEqual(COURSES[CID]);
  return kept;
}

function today(detail, typed) {
  let isBack = false;
  const box = { dataset: { actionBlur: BOXES[detail] }, value: typed, style: {}, focus: () => (isBack = true) };
  const stored = storedAfter(() => {
    DashClassManager.openClassManager();
    DashClassManager.handleBlur(box);
  });
  return { stored, isBack };
}

it.each([
  ['name', '  Science 8 Honours '],
  ['name', 'Sciences & <b>Arts</b> é'],
  ['name', '   '],
  ['grade', ' 10-12 '],
  ['grade', '  '],
  ['block', ' b '],
  ['block', 'x2'],
  ['block', 'Lunch club'],
  ['block', 'A label much longer than the box takes'],
  ['description', '  Two\nlines  '],
  ['description', ' '],
  ['lateWork', ' Within a week. '],
  ['lateWork', '  '],
])('%s, typed as %j, is stored as today’s page stores it (O1, O2, O6, O7, O9, O10)', (detail, typed) => {
  const old = today(detail, typed);
  let refusal;
  const stored = storedAfter(() => (refusal = saveClassDetail(CID, detail, typed)));
  expect(stored).toEqual(old.stored);
  expect(refusal).toBe(old.isBack ? 'blank name' : null);
});

it('saves a block choice, None too, as today’s press does (O8)', () => {
  for (const block of ['', 'A', 'X']) {
    const press = { dataset: { picker: 'cm-block', val: block }, parentElement: null, closest: () => null };
    const old = storedAfter(() => {
      DashClassManager.openClassManager();
      DashClassManager.handleAction('cmBlockChip', press);
    });
    expect(storedAfter(() => saveClassDetail(CID, 'block', block))).toEqual(old);
    expect(old.block).toBe(block);
  }
});

it('puts the name and the block where a student’s page and a report read them, and touches no other setting', () => {
  const stored = storedAfter(() => {
    saveClassDetail(CID, 'name', 'Science 9');
    saveClassDetail(CID, 'block', 'b');
  });
  // course.name and course.block: student_submit.page, and teacher/report-blocks.ts.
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
