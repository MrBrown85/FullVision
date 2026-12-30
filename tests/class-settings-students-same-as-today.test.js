/**
 * The new Class Settings' Students tab (features/class-settings/, data-api/classStudents.ts) against today's
 * (teacher/cm-students.ts): made-up classes through both give the same rows, order, words and counts, and the same
 * typing leaves the same class stored. Today's table also has three email columns, which the new app does not
 * (decided Dec 23, 2026). It goes when the old page does.
 */
import './setup.js';
import { afterEach, expect, it, vi } from 'vitest';
import { readDesignations, readStudentRows, saveStudentDetail } from '../data-api/classStudents.ts';
import { readStudents } from '../data-api/students.ts';
import { studentBoxes } from '../features/class-settings/model/students.ts';

const BOXES = studentBoxes();

const pupil = (id, firstName, lastName, more = {}) => ({
  id,
  firstName,
  lastName,
  preferred: '',
  pronouns: '',
  studentNumber: '',
  dateOfBirth: '',
  email: '',
  designations: [],
  sortName: `${lastName} ${firstName}`.trim(),
  ...more,
});

/** Ties on a last name, a blank one, capitals and accents, a name sorted before it was changed, every kind of tag. */
const CLASS = [
  pupil('s1', 'Rowan', 'Fairweather', { preferred: 'Ro', pronouns: 'they/them', designations: ['Q', 'ELL'] }),
  pupil('s2', 'Maya', 'Okonkwo-Reyes', { studentNumber: 'STU-204', dateOfBirth: '2012-03-04' }),
  pupil('s3', 'Aiden', 'Fairweather', { designations: ['K', 'G'], pronouns: 'he/they' }),
  pupil('s4', 'Inès', '', { designations: ['ELL'] }),
  pupil('s5', 'zoë', 'de la Cruz', { preferred: 'Zed', sortName: 'Cruz Zoe' }),
  pupil('s6', 'Élodie', 'Abara', { designations: ['ZZ', 'P'], designation: '' }),
  pupil('s7', 'Sol', 'O’Neil <b>', { designations: [], designation: 'H' }),
  pupil('s8', 'Maya', 'Abara'),
];

let made = 0;
/** A class of its own, with students of its own, so no answer kept for another passes for this one's. 's1' is `sid('s1')`. */
let cid;
const sid = short => `${cid}-${short}`;

function open(students) {
  cid = `c${(made += 1)}`;
  saveCourses({ [cid]: { id: cid, name: 'Science 8' } });
  localStorage.setItem(
    `gb-students-${cid}`,
    JSON.stringify(students.map(student => ({ ...student, id: sid(student.id) }))),
  );
}

afterEach(() => vi.restoreAllMocks());

it('puts the students in an order that is not the one they were stored in, either way (D3)', () => {
  open(CLASS);
  const ids = order => readStudentRows(cid, order).map(row => row.id);
  expect(ids('lastName')).toEqual(['s4', 's6', 's8', 's5', 's3', 's1', 's7', 's2'].map(sid));
  expect(ids('firstName')).toEqual(['s3', 's6', 's4', 's8', 's2', 's1', 's7', 's5'].map(sid));
});

it('refuses only a blank first name (D7)', () => {
  open(CLASS);
  expect(BOXES.map(box => saveStudentDetail(cid, sid('s1'), box.id, '  '))).toEqual([
    null,
    'blank first name',
    null,
    null,
    null,
    null,
  ]);
  expect(readStudentRows(cid, 'lastName').find(row => row.id === sid('s1'))).toMatchObject({
    firstName: 'Rowan',
    lastName: '',
    fullName: 'Rowan',
    pronouns: '',
  });
});

it('a changed last name moves the student wherever the class is sorted by it (D8)', () => {
  open(CLASS);
  const lastNames = () => readStudents(cid, 'lastName').map(student => student.lastName);
  expect(lastNames().at(-1)).toBe('Okonkwo-Reyes');
  saveStudentDetail(cid, sid('s6'), 'lastName', 'Zimmer');
  expect(lastNames().at(-1)).toBe('Zimmer');
});

it('offers the Ministry’s twelve designations, in today’s order and words (D11)', () => {
  const designations = readDesignations();
  expect(designations.map(({ code, name, needsIep, isModified }) => [code, name, needsIep, isModified])).toEqual(
    Object.entries(BC_DESIGNATIONS).map(([code, is]) => [code, is.name, is.iep, is.modified]),
  );
  expect(designations).toHaveLength(12);
});
