/**
 * An assessment given to another class, and a change made in both, from the new form (data-api/classCopies.ts,
 * linkedCopies.ts) against today's (teacher/assessment-copy.ts): the same work must arrive, no score may, and only what
 * the other class has not changed for itself may change. It goes when the old page does.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clearClass, seedClass, settle, U } from './helpers/pin-save-paths.js';
import { AssessmentCopy } from '../teacher/assessment-copy.ts';
import '../teacher/rubric-library.ts';
import { addCopy, duplicateWork, planCopy } from '../data-api/classCopies.ts';
import { makeLinkedChanges, readLinkedChanges } from '../data-api/linkedCopies.ts';

vi.mock('../shared/data-class-loading.ts', async actual => ({ ...(await actual()), loadClass: async () => {} }));

const [A, B] = [U(1), U(2)];
const LAB = U(31);
const GROUP = '11111111-1111-4111-8111-111111111111';

const tag = (id, label) => ({ id, code: label, label, text: `I can ${label}` });
/** The two classes number everything differently, and B has no Reasoning, no Unit 1 and no Lab Report. */
function seed(id, from, { categories, tags, rubrics = [], modules = [], assessments = [], scores = {} }) {
  seedClass(id, {
    students: [{ id: U(from + 1), firstName: 'Ava', lastName: 'Lee' }],
    categories,
    modules,
    rubrics,
    assessments,
    scores,
    learningMaps: {
      subjects: [],
      sections: tags.map(each => ({ id: `${each.id}s`, name: each.label, groupId: null, tags: [each] })),
      competencyGroups: [],
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    },
  });
  Object.assign(COURSES[id], { gradingSystem: 'both', name: id === A ? 'Science 8 (A)' : 'Science 8 (B)' });
}

const row = (id, name, tagIds) => ({ id, name, tagIds, levels: { 4: 'a', 3: 'b', 2: 'c', 1: 'd' } });
const lab = {
  id: LAB,
  title: 'Lab',
  description: 'Bring goggles.',
  date: '2026-10-05',
  dateAssigned: '2026-10-05',
  dueDate: '2026-10-12',
  type: 'summative',
  evidenceType: 'lab',
  categoryId: 'a-tests',
  category_id: 'a-tests',
  moduleId: 'a-unit',
  rubricId: 'a-lab',
  tagIds: ['a-plan', 'a-reason'],
  coreCompetencyIds: ['CT'],
  weight: 2,
  collaboration: 'pair',
  pairs: [[U(11)]],
  eachStudent: ['a-r2'],
  excludedStudents: [U(11)],
  copyGroup: GROUP,
};

function seedBoth(there = [], more = {}) {
  seed(A, 10, {
    categories: [{ id: 'a-tests', name: 'Tests', weight: 100 }],
    tags: [tag('a-plan', 'Plan'), tag('a-reason', 'Reason')],
    modules: [{ id: 'a-unit', name: 'Unit 1' }],
    rubrics: [
      { id: 'a-lab', name: 'Lab Report', criteria: [row('a-r1', 'Plan', ['a-plan']), row('a-r2', 'Write', [])] },
    ],
    assessments: [structuredClone({ ...lab, ...more })],
    scores: { [U(11)]: [{ id: U(81), assessmentId: LAB, tagId: 'a-r1', score: 3, date: '2026-10-06' }] },
  });
  seed(B, 20, {
    categories: [
      { id: 'b-tasks', name: 'Tasks', weight: 60 },
      { id: 'b-tests', name: 'tests', weight: 40 },
    ],
    tags: [tag('b-plan', 'Plan'), tag('b-write', 'Write')],
    assessments: structuredClone(there),
  });
}

let wasDemo;
beforeEach(() => {
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
  localStorage.clear();
});
afterEach(() => {
  clearClass(A);
  clearClass(B);
  localStorage.clear();
  window.isDemoMode = wasDemo;
});

/** What the other class has after, without ids and times that differ each time. A rubric's rows are named in their place. */
function outcome() {
  const rubrics = getRubrics(B);
  const names = new Map(
    rubrics.flatMap(({ id, name, criteria }) => [[id, name], ...criteria.map(c => [c.id, c.name])]),
  );
  const same = value =>
    JSON.parse(
      JSON.stringify(value, (key, held) => {
        if (key === 'created' || (key === 'id' && !names.has(held))) return '<new>';
        return names.get(held) ?? held;
      }),
    );
  const bare = ({ id, name, tagIds, criteria }) => ({
    id,
    name,
    tagIds: tagIds ?? [],
    criteria: criteria.map(c => [c.name, c.tagIds, c.levels]),
  });
  return { work: same(getAssessments(B)), rubrics: same(rubrics.map(bare)), scores: getScores(B) };
}

it.each([
  ['on a rubric', {}],
  [
    'for points, as a Draft',
    { rubricId: undefined, scoreMode: 'points', maxPoints: 20, studentsSeeFactored: true, isDraft: true },
  ],
])('copies work %s as today does, and no score', async (_name, more) => {
  const dates = { assigned: '2026-10-07', due: '' };
  seedBoth([], more);
  const today = AssessmentCopy.planCopy(A, getAssessments(A)[0], B);
  AssessmentCopy.applyCopy(getAssessments(A)[0], today, { dateAssigned: dates.assigned, dueDate: '' }, GROUP);
  const expected = outcome();
  localStorage.clear();
  seedBoth([], more);
  const plan = planCopy(A, getAssessments(A)[0], { classId: B, ...dates });
  expect(plan).toMatchObject({
    categoryId: 'b-tests',
    dropped: ['Reason'],
    rubricCopied: more.scoreMode ? '' : 'Lab Report',
  });
  await addCopy(A, getAssessments(A)[0], plan, Promise.resolve());
  const now = outcome();
  expect(now).toEqual(expected);
  expect(now.work).toHaveLength(1);
  expect(Object.values(now.scores).flat()).toEqual([]);
});

it('duplicates work with its students and groups, linked to nothing (E14)', async () => {
  seedBoth();
  duplicateWork(A, LAB);
  await settle();
  const [first, copy] = getAssessments(A);
  const { copyGroup: _link, ...rest } = first;
  expect(copy).toEqual({ ...rest, id: copy.id, created: copy.created, title: 'Lab (Copy)' });
  expect(getScores(A)[U(11)].filter(({ assessmentId }) => assessmentId === copy.id)).toEqual([]);
});

it('makes the same change where the copy still matched, and one Undo puts back what moved grades (N11, N12)', async () => {
  const copy = {
    ...lab,
    id: U(32),
    categoryId: 'b-tests',
    category_id: 'b-tests',
    moduleId: undefined,
    rubricId: undefined,
    tagIds: ['b-plan'],
    dueDate: '2026-10-20', // its own
    eachStudent: undefined,
  };
  const before = { ...lab, rubricId: undefined };
  const after = {
    ...before,
    title: 'Lab 2',
    dueDate: '2026-10-15',
    weight: 1,
    tagIds: ['a-reason'],
    evidenceType: 'oral',
  };
  seedBoth([copy], after);
  const today = AssessmentCopy.planLinkedEdit(A, before, after, B, getAssessments(B)[0]);
  AssessmentCopy.applyLinkedEdit(B, copy.id, today.patch);
  const expected = JSON.parse(JSON.stringify(getAssessments(B)[0]));
  localStorage.clear();
  seedBoth([copy], after);
  const [change] = await readLinkedChanges(A, before, after);
  expect(change.keeps).toEqual(today.skipped);
  expect(change.says).toEqual(['Title → Lab 2', 'Factor → 1×', 'Type → Oral', 'Competencies → none']);
  expect(change.moves.map(({ what }) => what)).toContain('factor');
  const undo = makeLinkedChanges(A, before, after, [change.copy]);
  const { tagIds, weight = 1, ...made } = JSON.parse(JSON.stringify(getAssessments(B)[0]));
  expect({ ...made, tagIds, weight }).toEqual(expected);
  undo();
  expect(getAssessments(B)[0]).toMatchObject({ title: 'Lab 2', weight: 2 });
});
