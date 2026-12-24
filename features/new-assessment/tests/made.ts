// Two classes for a test of the form in Demo Mode, one on Letter and Percent and one on Proficiency, with graded work.
import type { ClassId } from '../../../data-api/ids.ts';
import { toClassId } from '../../../data-api/ids.ts';
import { openFullVision } from '../../../data-api/open.ts';

export const PROFICIENCY = toClassId('prof');
const PUPILS = ['Avery', 'Blake', 'Casey'].map((firstName, at) => ({
  id: `s${at + 1}`,
  firstName,
  lastName: `Pupil ${at + 1}`,
}));
const row = (id: string, name: string, tag: string) => ({
  id,
  name,
  tagIds: [tag],
  levels: { 1: 'a', 2: 'b', 3: 'c', 4: 'd' },
});
const piece = (id: string, more: Readonly<Record<string, unknown>>) => ({
  id,
  title: id,
  date: '2026-10-10',
  type: 'summative',
  tagIds: [],
  categoryId: 'tests',
  ...more,
});
const score = (on: string, row: string, level: number) => ({ assessmentId: on, tagId: row, score: level });

const PARTS: Readonly<Record<string, unknown>> = {
  students: PUPILS,
  courseconfig: {
    student_page_enabled: true,
    return_grades: 'on_return',
    reportingTerms: [{ ordinal: 1, label: 'Term 1', starts_on: '2026-09-01', ends_on: '2026-11-30' }],
  },
  learningmap: {
    _customized: true,
    _flatVersion: 2,
    subjects: [],
    sections: [{ id: 'a', name: 'Inquiry', tags: ['Ask', 'Plan'].map(id => ({ id, label: id, text: id })) }],
  },
  categories: [
    { id: 'tests', name: 'Tests', weight: 60 },
    { id: 'labs', name: 'Labs', weight: 40 },
    { id: 'practice', name: 'Practice', weight: 0 },
  ],
  rubrics: [
    { id: 'r1', name: 'Lab', criteria: [row('c1', 'Questions', 'Ask'), row('c2', 'Method', 'Plan')] },
    { id: 'r2', name: 'Other', criteria: [row('d1', 'Voice', 'Ask')] },
  ],
  assessments: [
    piece('essay', { tagIds: ['Ask', 'Plan'] }),
    piece('lab', { rubricId: 'r1' }),
    piece('talk', { rubricId: 'r1', collaboration: 'pair', pairs: [['s1', 's2']], eachStudent: ['c1'] }),
    piece('undated', { date: '', tagIds: ['Ask'] }),
  ],
  scores: {
    s1: [score('essay', 'Ask', 4), score('essay', 'Plan', 2), score('lab', 'c1', 3), score('talk', 'c1', 3)],
    s2: [score('essay', 'Ask', 1), score('talk', 'c1', 1)],
    s3: [score('lab', 'c2', 2)],
  },
};

/** Once in a file, as the door opens once. Answers with the class on Letter and Percent. */
export async function openMade(): Promise<ClassId> {
  const keep = (part: string, value: unknown) =>
    // oxlint-disable-next-line no-restricted-globals -- the fixture puts a saved class there, which the door then opens
    localStorage.setItem(`gb-${part}`, JSON.stringify(value));
  keep('courses', {
    made: { id: 'made', name: 'Made 8', gradingSystem: 'both' },
    prof: { id: 'prof', name: 'Prof 8', gradingSystem: 'proficiency' },
  });
  keep('config', { activeCourse: 'made' });
  for (const id of ['made', 'prof']) for (const [part, value] of Object.entries(PARTS)) keep(`${part}-${id}`, value);
  keep('demo-mode', 1);
  const opened = await openFullVision();
  if (!opened) throw new Error('The made-up class did not open.');
  return opened;
}
