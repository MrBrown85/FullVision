import { expect, it, vi } from 'vitest';
import { toAssessmentId, toClassId, toStudentId } from '../../../data-api/ids.ts';
import { readRubricLevels } from '../../../data-api/studentRubrics.ts';
import { rubricTablesOf } from '../model/rubricTables.ts';
import { levelAt, pieceCalled } from './made.ts';

vi.mock(import('../../../data-api/studentRubrics.ts'), () => ({ readRubricLevels: vi.fn() }));

it('shows the columns a filter lets through, each with its own cell, and the average of them all (R5 R7)', () => {
  const cell = (text: string) => ({ text, level: 3, full: text });
  vi.mocked(readRubricLevels).mockReturnValue([
    {
      id: 'r1',
      name: 'Lab',
      pieces: ['a', 'b'].map(id => ({ id: toAssessmentId(id), title: id, date: '2026-10-04' })),
      criteria: [{ name: 'Data', cells: [cell('3'), cell('')], moved: null, average: levelAt(3) }],
    },
  ]);
  const [table] = rubricTablesOf(toClassId('eng'), toStudentId('ana'), [pieceCalled('b')]);
  expect(table?.columns.map(({ title }) => title)).toEqual(['b']);
  expect(table?.rows[0]).toMatchObject({ cells: [{ text: '—', tip: 'b, Oct 4: not scored' }], average: '3' });
});
