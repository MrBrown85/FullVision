// After an import: each new student is known by the id they were saved under.
import { expect, it, vi } from 'vitest';
import { toClassId, toStudentId } from '../../../data-api/ids.ts';
import { planImport } from '../model/importPlan.ts';
import { planSaved } from '../model/importSave.ts';
import { rowsIn } from '../model/listCells.ts';
import { readColumns } from '../model/listColumns.ts';

const { saved } = vi.hoisted(() => ({ saved: vi.fn() }));
vi.mock('../../../data-api/importRoster.ts', () => ({ saveImport: saved }));

const plan = (ticks: ReadonlyMap<string, boolean>) => {
  const file = 'Student Number,Name\n70,Priya Kaur\n70,Leo Martin\n';
  return planImport(readColumns(rowsIn(file)), new Map(), { roster: [], withdrawn: [] }, ticks, new Map());
};

it('names who has a blank by their own id, and says nothing was saved when it wasn’t (G22)', () => {
  const classId = toClassId('sci');
  saved.mockReturnValue([toStudentId('p'), toStudentId('l')]);
  expect(planSaved(classId, plan(new Map()))?.blanks).toEqual([
    { id: 'l', name: 'Leo Martin', what: 'student number' },
  ]);
  saved.mockReturnValue([toStudentId('l')]);
  expect(planSaved(classId, plan(new Map([['added-2', false]])))?.added).toEqual([{ id: 'l', name: 'Leo Martin' }]);
  saved.mockReturnValue(null);
  expect(planSaved(classId, plan(new Map()))).toBeNull();
});
