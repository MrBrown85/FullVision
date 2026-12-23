import { expect, it } from 'vitest';
import type { StudentRow } from '../../../data-api/classStudents.ts';
import { toStudentId } from '../../../data-api/ids.ts';
import { addedNote, BOXES, found, inPlace, says, studentsNote } from '../model/students.ts';

const Q = { code: 'Q', name: 'Learning Disability', about: '', iep: true, modified: false };

const made = (firstName: string, lastName: string, more: Partial<StudentRow> = {}): StudentRow => ({
  id: toStudentId(firstName),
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

const rowan = made('Rowan', 'Fairweather', { preferred: 'Ro', designations: [Q] });
const maya = made('Maya', 'Okonkwo-Reyes', { ell: true });
const ines = made('Inès', '', { designations: [Q], ell: true });
const CLASS = [rowan, maya, ines];
const names = (rows: readonly StudentRow[]) => rows.map(row => row.firstName);

it('names the boxes in the table’s order, and says each with its student (D1, D14)', () => {
  expect(BOXES.map(box => box.head)).toEqual([
    'Last Name',
    'First Name',
    'Preferred',
    'Pronouns',
    'Student Number',
    'Date of Birth',
  ]);
  expect(BOXES.map(box => says(box.says, rowan))).toEqual([
    'Last name, Rowan Fairweather',
    'First name, Rowan Fairweather',
    'Preferred name, Rowan Fairweather',
    'Pronouns, Rowan Fairweather',
    'Student number, Rowan Fairweather',
    'Date of birth, Rowan Fairweather',
  ]);
});

it('finds a student by any part of the first, last or preferred name, whatever the capitals (C2)', () => {
  expect(names(found(CLASS, ''))).toEqual(['Rowan', 'Maya', 'Inès']);
  expect(names(found(CLASS, '  FAIR '))).toEqual(['Rowan']);
  expect(names(found(CLASS, 'ay'))).toEqual(['Maya']);
  expect(names(found(CLASS, 'ro'))).toEqual(['Rowan']);
  expect(names(found(CLASS, 'o'))).toEqual(['Rowan', 'Maya']);
  // First name, then last, as today's page joins them.
  expect(names(found(CLASS, 'wan fair'))).toEqual(['Rowan']);
  expect(names(found(CLASS, 'fairweather rowan'))).toEqual([]);
  expect(names(found(CLASS, 'q'))).toEqual([]);
});

it('counts the students with designations and the ELL students, leaving out a count of none (C4)', () => {
  expect(studentsNote(CLASS)).toBe('2 with designations · 2 ELL');
  expect(studentsNote([rowan])).toBe('1 with designations');
  expect(studentsNote([maya])).toBe('1 ELL');
  expect(studentsNote([made('Sol', 'Abara')])).toBe('');
});

it('keeps a row where it was while a name changes, until someone joins or leaves (D8)', () => {
  const places = CLASS.map(row => row.id);
  const renamed = [maya, { ...rowan, lastName: 'Zed' }, ines];
  expect(inPlace(places, renamed)?.map(row => row.lastName)).toEqual(['Zed', 'Okonkwo-Reyes', '']);
  expect(inPlace(places, [...CLASS, made('Sol', 'Abara')])).toBeNull();
  expect(inPlace(places, [rowan, maya])).toBeNull();
  expect(inPlace(places, [rowan, maya, made('Sol', 'Abara')])).toBeNull();
  expect(inPlace([], [])).toEqual([]);
});

it('says who was added by the name they go by, and what to do next (C8)', () => {
  expect(addedNote(rowan)).toBe('Added Ro Fairweather. Type the next student, or press Escape to close.');
  expect(addedNote({ firstName: ' Inès ', lastName: ' ', preferred: '' })).toBe(
    'Added Inès. Type the next student, or press Escape to close.',
  );
});
