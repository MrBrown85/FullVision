import { expect, it } from 'vitest';
import { firstReportChoices } from '../model/choices.ts';
import { categoryTable, courseGradeLine } from '../model/grades.ts';
import { LABS, madeCard, madeWork } from './made.ts';

const { assessments: first } = firstReportChoices();

it('names the course grade for the class, with a dash for none', () => {
  expect(courseGradeLine(madeCard())).toEqual({ label: 'Course Grade', grade: 'Proficient · B 75%' });
  expect(courseGradeLine(madeCard({ gradingStyle: 'proficiency', courseGrade: '' }))).toEqual({
    label: 'Overall Proficiency',
    grade: '—',
  });
});

it('counts the pieces listed in each category, not one left off, and still lists a category with none', () => {
  const work = [madeWork('one'), madeWork('two'), madeWork('three', { status: 'missing' })];
  const choices = { ...first, onlyMissing: true, leftOff: [madeWork('one').id] };
  expect(categoryTable(madeCard({ work }), choices)?.rows).toEqual([
    { id: LABS, name: 'Labs', weight: '40%', assessments: 2, grade: 'Proficient · B 75%' },
    expect.objectContaining({ name: 'Tests', assessments: 0, grade: '—' }),
  ]);
});

it('prints no weights in a Proficiency class, and no table with no categories', () => {
  const table = categoryTable(madeCard({ gradingStyle: 'proficiency' }), first);
  expect(table).toMatchObject({ gradeTitle: 'Proficiency', hasWeights: false });
  expect(table?.rows[0]?.weight).toBe('');
  expect(categoryTable(madeCard({ categories: [] }), first)).toBeNull();
});
