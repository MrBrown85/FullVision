// A score and a tick stay where the teacher gave them while the rubric's rows change around them (U5 U6). The scores are the
// ones tests/made.ts put there: Avery has 3 on Evidence and 4 on Safety.
import { beforeAll, expect, it } from 'vitest';
import { fieldsOf, listOf, textOf } from '../../../data-api/check.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId, toStudentId } from '../../../data-api/ids.ts';
import { typeTick } from '../../../data-api/marking.ts';
import type { RubricRow } from '../../../data-api/wholeRubric.ts';
import { newBoxId, newRowId } from '../../../data-api/wholeRubric.ts';
import { rubricSaved } from '../model/saving.ts';
import { openMade, rubricIn } from './made.ts';

let classId: ClassId;
beforeAll(async () => {
  classId = await openMade();
});
const cell = () => ({ classId, assessmentId: toAssessmentId('lab'), studentId: toStudentId('s1') });
const stored = (part: string) => {
  // oxlint-disable-next-line no-restricted-globals -- what is stored is what is tested
  const value: unknown = JSON.parse(localStorage.getItem(`gb-${part}-made`) ?? 'null');
  return value;
};
/** Avery's marks on the lab by the name the criterion has now, as this device stores them. */
const marks = () => {
  const [lab] = listOf(stored('rubrics')).map(fieldsOf);
  const rows = listOf(lab?.['criteria']).map(fieldsOf);
  return listOf(fieldsOf(stored('scores'))['s1'])
    .map(fieldsOf)
    .filter(each => each['assessmentId'] === 'lab')
    .map(each => [textOf(rows.find(row => row['id'] === each['tagId'])?.['name']), each['score']]);
};
const saveRows = (change: (rows: readonly RubricRow[]) => readonly RubricRow[]) => {
  const was = rubricIn(classId);
  rubricSaved(classId, { ...was, rows: change(was.rows) });
};

it('a score stays on its criterion as criteria are renamed, moved, added and taken off (U5)', () => {
  saveRows(([first, second]) => [
    ...(second ? [second, { ...second, id: newRowId(), name: 'Method', boxes: [] }] : []),
    ...(first ? [{ ...first, name: 'Proof' }] : []),
  ]);
  expect(marks()).toEqual([
    ['Proof', 3],
    ['Safety', 4],
  ]);
  saveRows(rows => rows.filter(({ name }) => name !== 'Safety'));
  expect(marks().filter(([name]) => name)).toEqual([['Proof', 3]]);
});

it('a tick stays on its box, and one on a box taken off lands on no other (U6)', () => {
  const box = (label: string) => ({ id: newBoxId(), level: 3, label });
  const [kept, gone, added] = [box('Names it'), box('Shows it'), box('Checks it')];
  saveRows(([first, ...rest]) => (first ? [{ ...first, boxes: [gone, kept] }, ...rest] : []));
  const [row] = rubricIn(classId).rows;
  if (!row) throw new Error('No row.');
  for (const { id } of [kept, gone]) typeTick(cell(), row.id, id, true);
  saveRows(([first, ...rest]) =>
    first ? [...rest, { ...first, boxes: [added, { ...kept, label: 'Names all' }] }] : [],
  );
  // Avery's ticks as stored, by what each box now says.
  const ticked = listOf(fieldsOf(stored('rubric-checks'))['s1:lab']);
  const labels = rubricIn(classId).rows.flatMap(({ boxes }) =>
    boxes.filter(({ id }) => ticked.includes(id)).map(({ label }) => label),
  );
  expect(labels).toEqual(['Names all']);
});
