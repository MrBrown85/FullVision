import { afterEach, beforeEach, expect, it } from 'vitest';
import { noteChoice } from '../data-api/changes.ts';
import { toClassId, toTagId } from '../data-api/ids.ts';
import '../data-api/layer.ts';
import { ClassCopies } from '../shared/class-copies.ts';
import { _classUnavailable } from '../shared/class-state.ts';
import { _pageLocks } from '../shared/data-class-bundle.ts';
import { initData } from '../shared/data-class-loading.ts';
import { addCustomTag } from '../shared/data-observations.ts';
import { COURSES } from '../shared/data.ts';
import { addStarter } from '../data-api/observations.ts';
import { readMyStarters, removeStarter } from '../data-api/starters.ts';
import { deleteWords, formOf, readStartersPage } from '../features/observations/model/myStarters.ts';

const classId = toClassId('starters');
const respect = toTagId('respect');
const kind = { text: 'Kind to a new student', type: 'strength', context: null, tagIds: [respect] };

beforeEach(async () => {
  Object.assign(COURSES, { [classId]: { id: classId, name: 'Science 8' } });
  await initData(classId);
});
afterEach(() => {
  delete _classUnavailable[classId];
  _pageLocks['checking'] = 0;
  for (const { id } of readMyStarters()) removeStarter(id);
});

it('offers the six only to a teacher known to have none (K12)', () => {
  expect(readStartersPage(classId)).toMatchObject({ starters: [], isLost: false, canAdd: true });
  expect(readStartersPage(classId).suggested).toHaveLength(6);
  addStarter(kind);
  expect(readStartersPage(classId).suggested).toEqual([]);
});

it('never calls a list none before it has come, nor when it did not load', () => {
  _pageLocks['checking'] = 1;
  noteChoice();
  expect(readStartersPage(classId)).toMatchObject({ suggested: [], isLost: false, canAdd: false });
  _pageLocks['checking'] = 0;
  _classUnavailable[classId] = 'failed';
  noteChoice();
  expect(readStartersPage(classId)).toMatchObject({ suggested: [], isLost: true, isChecking: false, canAdd: false });
  addStarter(kind); // what is on this device shows all the same, and is not the whole list
  expect(readStartersPage(classId)).toMatchObject({ starters: [{ text: kind.text }], isLost: true, canAdd: false });
});

it('goes by the copy on this device when the class didn’t load', () => {
  addStarter(kind);
  ClassCopies.set('students', classId, '[]');
  _classUnavailable[classId] = 'failed';
  noteChoice();
  expect(readStartersPage(classId)).toMatchObject({ starters: [{ text: kind.text }], isLost: false, canAdd: true });
  ClassCopies.remove('students', classId);
});

it('leaves a class’s own tags out of the form (K5)', () => {
  addCustomTag(classId, 'Lab safety');
  expect(readStartersPage(classId).tagGroups.map(({ name }) => name)).toEqual([
    'Learning dispositions',
    'Relational and identity',
    'Core competencies',
  ]);
});

it('opens a form with what the starter has, or with nothing (K9)', () => {
  addStarter(kind);
  const [starter] = readMyStarters();
  expect(formOf(starter ?? null)).toEqual(kind);
  expect(formOf(null)).toEqual({ text: '', type: null, context: null, tagIds: [] });
});

it('asks before it deletes one, in today’s words (K11)', () => {
  expect(deleteWords('Kind')).toBe(
    'Delete “Kind” from all your classes? Observations already written with it stay as they are.',
  );
});
