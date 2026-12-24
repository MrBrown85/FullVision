// The new app's own copy of the class list template: today's, without its three columns for email addresses.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { rowsIn } from '../features/class-settings/model/listCells.ts';
import { readColumns } from '../features/class-settings/model/listColumns.ts';
import { studentsIn } from '../features/class-settings/model/listStudents.ts';

it('the template’s every column is one the page knows, and none is for an email address (F3)', () => {
  const list = readColumns(rowsIn(readFileSync('features/class-settings/web/roster-template.csv', 'utf8')));
  expect(list.columns).toHaveLength(8);
  for (const { heading, holds, knownBy } of list.columns) {
    expect(knownBy, heading).toBe('heading');
    expect(holds, heading).not.toBe('email');
  }
  const { students, leftOut } = studentsIn(list);
  expect([students.length, leftOut]).toEqual([5, []]);
});
