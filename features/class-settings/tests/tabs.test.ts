import { expect, it } from 'vitest';
import { TABS, tabOf } from '../model/tabs.ts';

it('has today’s seven tabs in order, and opens Details for a tab it doesn’t know (A7, B13)', () => {
  expect(TABS.map(({ name }) => name)).toEqual([
    'Details',
    'Students',
    'Reflect',
    'Student Page',
    'Grading',
    'Reporting Terms',
    'Competencies',
  ]);
  expect(tabOf('student-page')).toBe('student-page');
  expect([tabOf('nothing'), tabOf(undefined)]).toEqual(['details', 'details']);
});
