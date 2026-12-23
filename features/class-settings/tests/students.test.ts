import { expect, it } from 'vitest';
import type { StudentRow } from '../../../data-api/classStudents.ts';
import { toStudentId } from '../../../data-api/ids.ts';
import { says, studentBoxes, studentTable } from '../model/students.ts';

const Q = { code: 'Q', name: 'Learning Disability', words: '', iep: true, modified: false };

const made = (firstName: string, lastName: string, more: Partial<StudentRow> = {}): StudentRow => ({
  id: toStudentId(firstName),
  key: firstName,
  fullName: `${firstName} ${lastName}`.trim(),
  lastName,
  firstName,
  preferred: '',
  pronouns: '',
  number: '',
  born: '',
  designations: [],
  ell: false,
  ...more,
});

const rowan = made('Rowan', 'Fairwether', { preferred: 'Ro', designations: [Q] });
const maya = made('Maya', 'Okonkwo-Reyes', { ell: true });
const ines = made('Inès', '', { designations: [Q], ell: true });
const sol = made('Sol', 'Abara');
const CLASS = [rowan, maya, ines];
const names = (rows: readonly StudentRow[]) => rows.map(row => row.firstName);
const found = (typed: string) => names(studentTable(CLASS, typed, null, 'here').rows);

it('says each box with its student (D14)', () => {
  expect(studentBoxes().map(box => says(box.says, rowan))).toEqual([
    'Last name, Rowan Fairwether',
    'First name, Rowan Fairwether',
    'Preferred name, Rowan Fairwether',
    'Pronouns, Rowan Fairwether',
    'Student number, Rowan Fairwether',
    'Date of birth, Rowan Fairwether',
  ]);
});

it('finds a student by any part of the first, last or preferred name, whatever the capitals (C2)', () => {
  expect(found('')).toEqual(['Rowan', 'Maya', 'Inès']);
  expect(found('  FAIR ')).toEqual(['Rowan']);
  expect(found('o')).toEqual(['Rowan', 'Maya']);
  // First name, then last, as today's page joins them.
  expect(found('wan fair')).toEqual(['Rowan']);
  expect(found('fairwether rowan')).toEqual([]);
  expect(found('q')).toEqual([]);
});

it('counts the students with designations and the ELL students, leaving out a count of none (C4)', () => {
  const note = (...rows: StudentRow[]) => studentTable(rows, '', null, 'here').note;
  expect(note(...CLASS)).toBe('2 with designations · 2 ELL');
  expect(note(rowan)).toBe('1 with designations');
  expect(note(maya)).toBe('1 ELL');
  expect(note(sol)).toBe('');
});

it('keeps a row where it was, and in the search, while its name changes (D8)', () => {
  const { places } = studentTable(CLASS, 'fairwether', null, 'here');
  const renamed = [maya, { ...rowan, id: toStudentId('server-id'), lastName: 'Fairweather' }, ines];
  const after = studentTable(renamed, 'fairwether', places, 'here');
  expect(after.rows).toEqual([renamed[1]]);
  expect(after.places).toBe(places);
  // A new search or order starts afresh.
  expect(names(studentTable(renamed, 'fairwether', null, 'here').rows)).toEqual([]);
  expect(names(studentTable(renamed, '', null, 'here').rows)).toEqual(['Maya', 'Rowan', 'Inès']);
});

it('puts the rows afresh when someone joins or leaves', () => {
  const { places } = studentTable(CLASS, '', null, 'here');
  for (const rows of [
    [sol, ...CLASS],
    [maya, rowan],
    [sol, maya, rowan],
  ])
    expect(names(studentTable(rows, '', places, 'here').rows)).toEqual(names(rows));
});

it.each([
  ['here', true, 'No students in this class yet.'],
  ['offline', true, 'No students in this class yet.'],
  ['coming', false, 'Loading this class…'],
  ['unchecked', false, 'Loading this class…'],
  ['failed', false, 'This class could not be loaded.'],
] as const)('with nobody to show in a class that is %s, offers to add students: %s', (state, isEmpty, says) => {
  expect(studentTable([], '', null, state)).toMatchObject({ isEmpty, says });
  expect(studentTable(CLASS, ' zed ', null, state)).toMatchObject({ isEmpty: false, says: 'No students match “zed”.' });
  expect(studentTable(CLASS, '', null, state).says).toBe('');
});
