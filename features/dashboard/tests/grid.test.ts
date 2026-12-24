import { expect, it } from 'vitest';
import { toClassId } from '../../../data-api/ids.ts';
import { readStudentsGrid } from '../model/grid.ts';

// Every grade in it is held to today's page by tests/dashboard-students-same-as-today.test.js.
it('says which heading it is sorted by, and which way (Z9)', () => {
  const headings = (sort: string) =>
    readStudentsGrid(toClassId('none'), '', 'all', sort).headings.map(({ name, sorted }) => [name, sorted]);
  expect(headings('overall-desc')).toEqual([
    ['Student', 'none'],
    ['Overall', 'descending'],
    ['Last Observed', 'none'],
  ]);
  expect(headings('obs:asc').at(-1)).toEqual(['Last Observed', 'ascending']);
});
