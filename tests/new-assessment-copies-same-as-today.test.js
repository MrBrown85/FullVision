/**
 * An assessment given to another class, and a change made in both, from the new form (data-api/classCopies.ts,
 * linkedCopies.ts) against today's (teacher/assessment-copy.ts): the same work must arrive, no score may, and only what
 * the other class has not changed for itself may change. It goes when the old page does.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clearClass, seedClass, settle, U } from './helpers/pin-save-paths.js';
import { duplicateWork } from '../data-api/classCopies.ts';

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

it('duplicates work with its students and groups, linked to nothing (E14)', async () => {
  seedBoth();
  duplicateWork(A, LAB);
  await settle();
  const [first, copy] = getAssessments(A);
  const { copyGroup: _link, ...rest } = first;
  expect(copy).toEqual({ ...rest, id: copy.id, created: copy.created, title: 'Lab (Copy)' });
  expect(getScores(A)[U(11)].filter(({ assessmentId }) => assessmentId === copy.id)).toEqual([]);
});
