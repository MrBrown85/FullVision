import { expect, it } from 'vitest';
import { columnParts, fill, measure, planPages } from '../model/layout.ts';
import { choicesOf } from './made.ts';

const plan = (students: number, columns: number, more: Parameters<typeof choicesOf>[0] = {}) =>
  planPages(measure(choicesOf(more)), { students, columns, final: 0.5, average: true, twoLines: false });
const sum = (all: readonly { readonly count: number }[]) => all.reduce((total, { count }) => total + count, 0);

it('splits columns evenly, with the final grade on the last page', () => {
  const counts = (...given: Parameters<typeof columnParts>) => columnParts(...given).map(({ count }) => count);
  expect(counts(10, 16, 14)).toEqual([10]);
  expect(counts(51, 16, 14)).toEqual([13, 13, 13, 12]);
  expect(counts(30, 16, 14)).toEqual([16, 14]);
  expect(counts(20, 16, 0)).toEqual([10, 10, 0]);
  expect(counts(0, 16, 14)).toEqual([0]);
});

it('stretches rows and columns over the space, then adds blank ones (M9)', () => {
  expect(fill(7, 28, 0.3)).toEqual({ each: 0.25, blank: 0 });
  expect(fill(7, 3, 0.35)).toEqual({ each: 0.35, blank: 17 });
});

it('puts every student and every column on a page once, and never over the paper’s edge (M9)', () => {
  for (const paper of ['letter', 'legal'] as const)
    for (const size of ['normal', 'compact'] as const)
      for (const students of [1, 27, 34, 61])
        for (const columns of [0, 1, 15, 16, 51]) {
          const pages = plan(students, columns, { paper, size });
          const across = pages.filter(page => page.students.start === 0);
          const down = pages.filter(page => page.columns.start === 0);
          expect([sum(across.map(page => page.columns)), sum(down.map(page => page.students))]).toEqual([
            columns,
            students,
          ]);
          const sizes = measure(choicesOf({ paper, size }));
          for (const page of pages) {
            const rows = page.students.count + page.blankRows + 1;
            const { header, band, titles, key } = sizes;
            expect(rows * page.rowHeight + header + band + titles + key).toBeLessThan(sizes.height);
            const wide = (page.columns.count + page.blankColumns) * page.columnWidth + page.final;
            expect(wide + sizes.number + sizes.name).toBeLessThan(sizes.width);
          }
        }
});

it('has no page without students', () => {
  expect(plan(0, 10)).toEqual([]);
});
