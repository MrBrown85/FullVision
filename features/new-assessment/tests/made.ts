// Two classes for a test of the form, one on Letter and Percent and one on Proficiency, with graded work.
import type { ClassId } from '../../../data-api/ids.ts';
import { toClassId } from '../../../data-api/ids.ts';
import type { MadeClass } from '../../../tests/helpers/made-class.ts';
import { openMadeClasses, TERMS } from '../../../tests/helpers/made-class.ts';

export const PROFICIENCY = toClassId('prof');
const row = (id: string, name: string, competency: string) => ({
  id,
  name,
  competencies: [competency],
  words: { 1: 'a', 2: 'b', 3: 'c', 4: 'd' },
});
const piece = (id: string, more: Readonly<Record<string, unknown>>) => ({
  id,
  title: id,
  assigned: '2026-10-10',
  kind: 'summative',
  category: 'tests',
  ...more,
});

const PARTS: Pick<MadeClass, 'students' | 'competencies' | 'categories' | 'rubrics' | 'work' | 'levels'> = {
  students: ['Avery', 'Blake', 'Casey'],
  competencies: ['Ask', 'Plan'],
  categories: [
    { id: 'tests', name: 'Tests', weight: 60 },
    { id: 'labs', name: 'Labs', weight: 40 },
    { id: 'practice', name: 'Practice', weight: 0 },
  ],
  rubrics: [
    { id: 'r1', name: 'Lab', rows: [row('c1', 'Questions', 'Ask'), row('c2', 'Method', 'Plan')] },
    { id: 'r2', name: 'Other', rows: [row('d1', 'Voice', 'Ask')] },
  ],
  work: [
    piece('essay', { competencies: ['Ask', 'Plan'] }),
    piece('lab', { rubric: 'r1' }),
    piece('talk', { rubric: 'r1', way: 'pair', groups: [['s1', 's2']], eachStudent: ['c1'] }),
    piece('undated', { assigned: '', competencies: ['Ask'] }),
  ],
  levels: [
    ['s1', 'essay', 'Ask', 4],
    ['s1', 'essay', 'Plan', 2],
    ['s1', 'lab', 'c1', 3],
    ['s1', 'talk', 'c1', 3],
    ['s2', 'essay', 'Ask', 1],
    ['s2', 'talk', 'c1', 1],
    ['s3', 'lab', 'c2', 2],
  ],
};

/** Answers with the class on Letter and Percent. */
export async function openMade(): Promise<ClassId> {
  const holds = { studentPage: true, returns: 'on_return', terms: TERMS.slice(0, 1) };
  return openMadeClasses(
    { id: 'made', fields: { name: 'Made 8', gradingStyle: 'both', ...holds }, ...PARTS },
    { id: PROFICIENCY, fields: { name: 'Prof 8', gradingStyle: 'proficiency', ...holds }, ...PARTS },
  );
}
