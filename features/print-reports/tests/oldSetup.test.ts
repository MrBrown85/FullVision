import { expect, it } from 'vitest';
import { openSetup } from '../model/oldSetup.ts';

const opened = (old: object) => openSetup({ saved: null, old: { quick: null, form: null, ...old } });

it('a class with nothing saved opens as Grades with no feedback pages (R24)', () => {
  const setup = opened({});
  expect(setup.setup).toBe('grades');
  expect(setup.parts).toEqual(['header', 'assessments', 'category-summary', 'course-grade']);
  expect(Object.values(setup.feedback)).toEqual([false, false, false]);
});

it('a form built block by block opens as the parts it printed, with one student’s left off still off theirs', () => {
  const cell = (block: string, more = {}) => ({ cells: [{ block, ...more }] });
  const form = {
    pinned: 'parent-response',
    perStudent: { ava: { hide: ['legend', 'missing-work'] } },
    sides: [
      { rows: [cell('header'), cell('parent-response'), cell('legend'), cell('teacher-narrative', { lines: 6 })] },
      { rows: [{ cells: [{ block: 'missing-work' }, { block: 'grade-table', options: { score: false } }] }] },
    ],
  };
  const setup = opened({ form });
  expect(setup.parts).toEqual(['header', 'legend', 'teacher-narrative', 'assessments', 'parent-response']);
  expect(setup.lines).toEqual({ 'teacher-narrative': 6 });
  expect(setup.options['assessments']).toMatchObject({ organize: 'month', order: 'newest', score: false });
  expect(setup.perStudent['ava']?.off).toEqual(['legend']);
});
