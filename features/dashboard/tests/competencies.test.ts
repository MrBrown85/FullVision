import { expect, it } from 'vitest';
import type { CoveredRow } from '../../../data-api/covered.ts';
import { toClassId, toCompetencyId, toStudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { competenciesTile, ticksOf } from '../model/competencies.ts';

const student = (id: string, name: string): Student => ({
  id: toStudentId(id),
  name,
  shortName: name,
  firstName: name,
  lastName: '',
  pronouns: '',
  number: '',
  flagged: false,
  initials: '',
  colour: '',
  designations: [],
});
const STUDENTS = [student('a', 'Ana'), student('b', 'Ben'), student('c', 'Cy')];
const row = (id: string, count: number): CoveredRow => ({
  id: toCompetencyId(id),
  name: id,
  count,
  bands: [
    { level: 2, name: 'Developing', students: [toStudentId('a')] },
    { level: 4, name: 'Extending', students: [toStudentId('c')] },
  ],
});
const TERM = { number: 1, name: 'Term 1', starts: '2026-09-01', ends: '2027-01-29' };
const tile = (rows: readonly CoveredRow[], span = '') =>
  competenciesTile(toClassId('eng'), {
    readTermNow: () => TERM,
    readCovered: () => [
      { name: 'Reading', rows },
      { name: '', rows: [row('loose', 0)] },
    ],
    readCoreCovered: () => [
      { name: 'Communicating', count: 1 },
      { name: 'Collaborating', count: 4 },
      { name: 'Creative Thinking', count: 0 },
    ],
    readStudents: () => STUDENTS,
    readClassChoice: kind => (kind === 'comp-span' ? span : ''),
  });

it('gives each student a tick, the strongest first and no mark last (R7 R9)', () => {
  expect(ticksOf(STUDENTS, row('x', 1)).map(({ words }) => words)).toEqual([
    'Cy, Extending',
    'Ana, Developing',
    'Ben, No Mark Yet',
  ]);
});

it('lists what the work has covered, and counts the rest (R1 R2 R13 S1 S3 Q5)', () => {
  expect(tile([row('Inquiry', 2), row('Voice', 0)])).toMatchObject({
    span: 'term',
    term: 'Term 1',
    folders: [{ name: '', rows: [{ name: 'Inquiry', count: 2 }] }],
    notAssessed: { words: '2 Not Assessed This Term', names: ['Voice', 'loose'] },
    core: [
      { name: 'Collaborating', fill: 100 },
      { name: 'Communicating', fill: 25 },
    ],
    notTagged: { words: '1 Not Tagged This Term' },
  });
  expect(tile([], 'year')).toMatchObject({ span: 'year', noCurricular: 'Nothing assessed this year yet.' });
});
