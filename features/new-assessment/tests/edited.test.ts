// Changing work that is graded, on the form: what asks first, and the marks stored after. What each expects is the line of
// docs/plans/assignments-parity.md it names, and the marks are the ones tests/made.ts put there.
import { beforeAll, expect, it } from 'vitest';
import { fieldsOf, listOf, textOf } from '../../../data-api/check.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId, toCategoryId, toRowId, toRubricId, toStudentId } from '../../../data-api/ids.ts';
import { readToday } from '../../../data-api/newAssessment.ts';
import { readMark, setLevel } from '../../../data-api/marks.ts';
import { readReturnState, returnGrades } from '../../../data-api/returns.ts';
import { lookInClass } from '../../../data-api/rubricElsewhere.ts';
import { undoChange } from '../../../data-api/undo.ts';
import type { AssessmentDraft } from '../model/draft.ts';
import { openEdit } from '../model/form.ts';
import { formSaved, questionsBefore } from '../model/saving.ts';
import { openMade, PROFICIENCY } from './made.ts';

let classId: ClassId;
beforeAll(async () => {
  classId = await openMade();
  await lookInClass(PROFICIENCY);
});

const edited = (inClass: ClassId, id: string, changes: Partial<AssessmentDraft>) => {
  const was = openEdit(inClass, toAssessmentId(id));
  if (!was) throw new Error('No work.');
  return { was, form: { ...was, draft: { ...was.draft, ...changes } } };
};
const asks = (inClass: ClassId, id: string, changes: Partial<AssessmentDraft>) => {
  const { was, form } = edited(inClass, id, changes);
  return questionsBefore(form, was, 'save').map(({ title }) => title);
};
const stored = (part: string): unknown =>
  // oxlint-disable-next-line no-restricted-globals -- what is stored is what is tested
  JSON.parse(localStorage.getItem(`gb-${part}-made`) ?? 'null');
const storedWork = (id: string) =>
  listOf(stored('assessments'))
    .map(fieldsOf)
    .find(each => each['id'] === id) ?? {};
/** A student's marks on it as this device stores them, by row. */
const marks = (student: string, id: string) =>
  Object.fromEntries(
    listOf(fieldsOf(stored('scores'))[student])
      .map(fieldsOf)
      .filter(each => each['assessmentId'] === id && each['score'])
      .map(each => [textOf(each['tagId']), each['score']]),
  );

it('a Category always asks with letter grades, and on Proficiency only into or out of a 0% one (J5)', () => {
  const to = (id: string) => ({ categoryId: toCategoryId(id) });
  expect(asks(classId, 'lab', to('labs'))).toEqual(['Change the Category?']);
  expect(asks(PROFICIENCY, 'lab', to('labs'))).toEqual([]);
  expect(asks(PROFICIENCY, 'lab', to('practice'))).toEqual(['Change the Category?']);
});

it('a first date asks when it takes the work out of a term, and one taken off is saved as today (J7)', async () => {
  expect(asks(classId, 'undated', { assigned: '2026-10-10' })).toEqual([]);
  expect(asks(classId, 'undated', { assigned: '2026-12-01' })).toEqual(['Change the Date Assigned?']);
  const { form } = edited(classId, 'lab', { assigned: '' });
  await formSaved(form, 'save');
  expect(storedWork('lab')['date']).toBe(readToday(classId));
});

it('a different rubric, or none, asks on scored work, and not where nobody is scored (K45 U8)', () => {
  const to = (id: string | null) => ({ rubricId: id === null ? null : toRubricId(id) });
  expect(asks(classId, 'lab', to('r2'))[0]).toBe('Change the Rubric?');
  expect(asks(classId, 'lab', to(null))[0]).toBe('Change the Rubric?');
  expect(asks(classId, 'undated', { ...to('r2'), scoring: 'rubric' })).toEqual([]);
});

it('a row back to the group leaves each member’s own mark, and one Undo puts it and the Factor back (L13)', async () => {
  const { form } = edited(classId, 'talk', { each: { [toRowId('c1')]: false }, factor: 2 });
  const saved = await formSaved(form, 'save');
  const talk = () => [storedWork('talk')['weight'] ?? 1, listOf(storedWork('talk')['eachStudent'])];
  expect([marks('s1', 'talk'), marks('s2', 'talk')]).toEqual([{ c1: 3 }, { c1: 1 }]);
  expect(saved.words).toMatch(/Avery Pupil 1 and Blake Pupil 2 keep their own marks on Questions\./);
  expect(talk()).toEqual([2, []]);
  if (saved.undo) undoChange(saved.undo);
  expect(talk()).toEqual([1, ['c1']]);
  expect([marks('s1', 'talk'), marks('s2', 'talk')]).toEqual([{ c1: 3 }, { c1: 1 }]);
});

it('a rubric on work scored by competency takes its marks to the criteria that carry them, and makes no draft (U9)', async () => {
  const [essay, avery, blake] = [toAssessmentId('essay'), toStudentId('s1'), toStudentId('s2')];
  returnGrades(classId, essay, [avery, blake]);
  const { form } = edited(classId, 'essay', {
    scoring: 'rubric',
    rubricId: toRubricId('r1'),
  });
  expect((await formSaved(form, 'save')).stop).toBeNull();
  // Questions carries Ask, and Method carries Plan.
  const levels = readMark({ classId, assessmentId: essay, studentId: avery }).levels;
  expect(levels).toMatchObject({ c1: { level: 4 }, c2: { level: 2 } });
  // The next mark anywhere stores the class's marks again, as today (e2e/rubric-attach-keeps-marks.spec.js).
  setLevel({ classId, assessmentId: toAssessmentId('lab'), studentId: blake }, toRowId('c1'), {
    level: 2,
    plusMinus: 0,
  });
  expect([marks('s1', 'essay'), marks('s2', 'essay')]).toEqual([{ c1: 4, c2: 2 }, { c1: 1 }]);
  expect([avery, blake].map(id => readReturnState(classId, id, essay)?.stands)).toEqual(['returned', 'returned']);
});
