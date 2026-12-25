// Two classes in Demo Mode with a rubric in the first, which three students are scored on.
import { vi } from 'vitest';
import type { ClassId } from '../../../data-api/ids.ts';
import { toClassId, toRubricId } from '../../../data-api/ids.ts';
import { openFullVision } from '../../../data-api/open.ts';
import type { WholeRubric } from '../../../data-api/wholeRubric.ts';
import { readWholeRubric } from '../../../data-api/wholeRubric.ts';

export const OTHER = toClassId('other');
export const LAB = toRubricId('r1');

const PUPILS = ['Avery', 'Blake', 'Casey', 'Devon'].map((firstName, at) => ({
  id: `s${at + 1}`,
  firstName,
  lastName: `Pupil ${at + 1}`,
}));
const row = (id: string, name: string) => ({ id, name, tagIds: [], levels: { 1: 'a', 2: 'b', 3: 'c', 4: 'd' } });
const talk = (id: string, own: string, second = 'Safety') => ({
  id,
  name: 'Talk',
  copyGroup: 'talks',
  criteria: [row(`${own}1`, 'Evidence'), row(`${own}2`, second)],
});
const score = (on: string, row: string, level: number) => ({ assessmentId: on, tagId: row, score: level });

/** Once in a file, as the door opens once. `hasLinked`: with Talk in both classes, linked, its second row renamed in the
    other, where Avery is scored on the first. */
export async function openMade(hasLinked = false): Promise<ClassId> {
  const keep = (part: string, value: unknown) =>
    // oxlint-disable-next-line no-restricted-globals -- the fixture puts a saved class there, which the door then opens
    localStorage.setItem(`gb-${part}`, JSON.stringify(value));
  const style = { gradingSystem: 'proficiency' };
  keep('courses', {
    made: { id: 'made', name: 'Made 8', ...style },
    other: { id: 'other', name: 'Other 8', ...style },
  });
  keep('config', { activeCourse: 'made' });
  for (const id of ['made', 'other']) {
    keep(`students-${id}`, PUPILS);
    // Each class has its own Plan. Only the first has Ask.
    const tags = [{ id: `${id}-plan`, label: 'Plan' }, ...(id === 'made' ? [{ id: 'ask', label: 'Ask' }] : [])];
    keep(`learningmap-${id}`, {
      _customized: true,
      _flatVersion: 2,
      subjects: [],
      sections: [{ id: `${id}-1`, name: 'Inquiry', tags }],
    });
  }
  keep('rubrics-made', [
    { id: 'r1', name: 'Lab Report', criteria: [row('c1', 'Evidence'), row('c2', 'Safety')] },
    { id: 'r2', name: 'Essay', criteria: [row('c3', 'Voice')] },
    ...(hasLinked ? [talk('t', 'a')] : []),
  ]);
  if (hasLinked) {
    keep('rubrics-other', [talk('u', 'b', 'Safe Work')]);
    keep('assessments-other', [{ id: 'there', title: 'There', date: '2026-10-10', tagIds: [], rubricId: 'u' }]);
    keep('scores-other', { s1: [score('there', 'b1', 3)] });
  }
  keep('assessments-made', [
    { id: 'lab', title: 'Lab 1', date: '2026-10-10', tagIds: [], rubricId: 'r1' },
    { id: 'lab2', title: 'Lab 2', date: '2026-11-10', tagIds: [], rubricId: 'r1' },
  ]);
  keep('scores-made', {
    s1: [score('lab', 'c1', 3), score('lab', 'c2', 4)],
    s2: [score('lab', 'c1', 3)],
    s3: [score('lab2', 'c1', 2)],
  });
  keep('demo-mode', 1);
  vi.stubGlobal('isDemoMode', () => true); // every class is on this device
  const opened = await openFullVision();
  if (!opened) throw new Error('The made-up class did not open.');
  return opened;
}

export function rubricIn(classId: ClassId, id = LAB): WholeRubric {
  const rubric = readWholeRubric(classId, id);
  if (!rubric) throw new Error('The rubric is not there.');
  return rubric;
}
