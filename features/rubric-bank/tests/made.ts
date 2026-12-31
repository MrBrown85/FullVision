// Two classes with a rubric in the first, which three students are scored on.
import type { ClassId } from '../../../data-api/ids.ts';
import { toClassId, toRubricId } from '../../../data-api/ids.ts';
import type { WholeRubric } from '../../../data-api/wholeRubric.ts';
import { readWholeRubric } from '../../../data-api/wholeRubric.ts';
import type { MadeLevel } from '../../../tests/helpers/made-class.ts';
import { openMadeClasses } from '../../../tests/helpers/made-class.ts';

export const OTHER = toClassId('other');
export const LAB = toRubricId('r1');

const PUPILS = ['Avery', 'Blake', 'Casey', 'Devon'];
const row = (id: string, name: string) => ({ id, name, words: { 1: 'a', 2: 'b', 3: 'c', 4: 'd' } });
const talk = (id: string, own: string, second = 'Safety') => ({
  id,
  name: 'Talk',
  copyGroup: 'talks',
  rows: [row(`${own}1`, 'Evidence'), row(`${own}2`, second)],
});
const LEVELS: readonly MadeLevel[] = [
  ['s1', 'lab', 'c1', 3],
  ['s1', 'lab', 'c2', 4],
  ['s2', 'lab', 'c1', 3],
  ['s3', 'lab2', 'c1', 2],
];

/** `hasLinked`: with Talk in both classes, linked, its second row renamed in the other, where Avery is scored on the first.
    Each class has its own Plan. Only the first has Ask. */
export async function openMade(hasLinked = false): Promise<ClassId> {
  const plan = (own: string) => ['competency', `${own}-plan`, { name: 'Plan', heading: 'Inquiry' }] as const;
  return openMadeClasses(
    {
      id: 'made',
      fields: { name: 'Made 8', gradingStyle: 'proficiency' },
      students: PUPILS,
      levels: LEVELS,
      rubrics: [
        { id: 'r1', name: 'Lab Report', rows: [row('c1', 'Evidence'), row('c2', 'Safety')] },
        { id: 'r2', name: 'Essay', rows: [row('c3', 'Voice')] },
        ...(hasLinked ? [talk('t', 'a')] : []),
      ],
      work: [
        { id: 'lab', title: 'Lab 1', assigned: '2026-10-10', rubric: 'r1' },
        { id: 'lab2', title: 'Lab 2', assigned: '2026-11-10', rubric: 'r1' },
      ],
      more: [plan('made'), ['competency', 'ask', { name: 'Ask', heading: 'Inquiry' }]],
    },
    {
      id: OTHER,
      fields: { name: 'Other 8', gradingStyle: 'proficiency' },
      students: PUPILS,
      more: [plan('other')],
      rubrics: hasLinked ? [talk('u', 'b', 'Safe Work')] : [],
      work: hasLinked ? [{ id: 'there', title: 'There', assigned: '2026-10-10', rubric: 'u' }] : [],
      levels: hasLinked ? [['s1', 'there', 'b1', 3]] : [],
    },
  );
}

export function rubricIn(classId: ClassId, id = LAB): WholeRubric {
  const rubric = readWholeRubric(classId, id);
  if (!rubric) throw new Error('The rubric is not there.');
  return rubric;
}
