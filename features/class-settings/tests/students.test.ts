import { expect, it } from 'vitest';
import type { StudentRow } from '../../../data-api/classStudents.ts';
import type { ClassState } from '../../../data-api/classes.ts';
import { toStudentId } from '../../../data-api/ids.ts';
import type { Places } from '../model/students.ts';
import {
  designationCell,
  refusalSays,
  refusalsAfter,
  refusalsLeft,
  says,
  studentBoxes,
  studentTab,
} from '../model/students.ts';

const Q = {
  code: 'Q',
  name: 'Learning Disability',
  words: '',
  isLowIncidence: false,
  needsIep: true,
  isModified: false,
};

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
const NOWHERE = { all: [], shown: [] };
const tabOf = (
  rows: readonly StudentRow[],
  find: string,
  was: Places = NOWHERE,
  state: ClassState = 'here',
  canChange = true,
) => studentTab(rows, find, was, state, canChange);
const found = (typed: string) => names(tabOf(CLASS, typed).rows);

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
  const note = (...rows: StudentRow[]) => tabOf(rows, '').note;
  expect(note(...CLASS)).toBe('2 With Designations · 2 ELL');
  expect(note(rowan)).toBe('1 With Designations');
  expect(note(maya)).toBe('1 ELL');
  expect(note(sol)).toBe('');
});

it('keeps a row where it was, and in the search, while its name changes (D8)', () => {
  const { places } = tabOf(CLASS, 'fairwether');
  const renamed = [maya, { ...rowan, id: toStudentId('server-id'), lastName: 'Fairweather' }, ines];
  const after = tabOf(renamed, 'fairwether', places);
  expect(after.rows).toEqual([renamed[1]]);
  expect(after.places).toBe(places);
  // A new search or order starts afresh.
  expect(names(tabOf(renamed, 'fairwether').rows)).toEqual([]);
  expect(names(tabOf(renamed, '').rows)).toEqual(['Maya', 'Rowan', 'Inès']);
});

it('puts in a student who joins, and takes out one who leaves, and moves nobody else', () => {
  const { places } = tabOf(CLASS, '');
  const shown = (...rows: StudentRow[]) => names(tabOf(rows, '', places).rows);
  expect(shown(sol, ...CLASS)).toEqual(['Sol', 'Rowan', 'Maya', 'Inès']);
  expect(shown(maya, rowan)).toEqual(['Rowan', 'Maya']);
  // Rowan's changed name puts him after Maya in the order. He stays first, and Sol goes after him.
  expect(shown(maya, rowan, sol, ines)).toEqual(['Rowan', 'Sol', 'Maya', 'Inès']);
  const { places: searched } = tabOf(CLASS, 'ro');
  expect(names(tabOf([sol, ...CLASS], 'ro', searched).rows)).toEqual(['Rowan']);
});

it('holds its places when two rows have one id', () => {
  const twice = [rowan, maya, rowan];
  const { places } = tabOf(twice, '');
  expect(tabOf(twice, '', places).places).toBe(places);
  const { places: held } = tabOf(CLASS, '');
  expect(tabOf([...CLASS, rowan], '', held).places).toBe(held);
});

it.each([
  ['here', 'add students', 'No students in this class yet.'],
  ['offline', 'add students', 'No students in this class yet.'],
  ['coming', 'table', 'Loading this class…'],
  ['unchecked', 'table', 'Loading this class…'],
  ['failed', 'not loaded', 'This Class Didn’t Load'],
] as const)('with nobody to show in a class that is %s, shows: %s', (state, shows, says) => {
  expect(tabOf([], '', NOWHERE, state)).toMatchObject({ shows, says });
  expect(tabOf([], '', NOWHERE, state, false).shows).toBe(state === 'failed' ? 'not loaded' : 'table');
  expect(tabOf(CLASS, ' zed ', NOWHERE, state)).toMatchObject({ shows: 'table', says: 'No students match “zed”.' });
  expect(tabOf(CLASS, '', NOWHERE, state)).toMatchObject({ shows: 'table', says: '' });
});

it('offers the designations a student doesn’t have, and says if one carries an IEP or a changed program (D10, D11)', () => {
  const { others, needsIep, isModified } = designationCell(rowan);
  expect(others.map(({ code }) => code)).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'K', 'P', 'R']);
  expect([needsIep, isModified]).toEqual([true, false]);
  expect(designationCell(maya)).toMatchObject({ needsIep: false, isModified: false });
});

it('says why a change to a row was refused', () => {
  expect(refusalSays([])).toBe('');
  expect(refusalSays(['blank first name'])).toBe('First name is required.');
  expect(refusalSays(['blank first name', 'not saved'])).toBe('The change was not saved. Try again.');
});

it('drops a refusal for good when another device changes the box, even back to what it was', () => {
  const refused = refusalsAfter([], sol, 'firstName', 'not saved');
  expect(refusalsLeft(refused, { ...sol, lastName: 'Zimmer' })).toBe(refused);
  const left = refusalsLeft(refused, { ...sol, firstName: 'Saul' });
  expect(left).toEqual([]);
  expect(refusalsLeft(left, sol)).toEqual([]);
});

it('keeps the other boxes’ refusals when one is tried again, but not a refused designation’s', () => {
  const both = refusalsAfter(refusalsAfter([], sol, 'lastName', 'not saved'), sol, 'given', 'not saved');
  expect(both.map(({ what }) => what)).toEqual(['lastName', 'given']);
  expect(refusalsLeft(both, sol)).toBe(both);
  expect(refusalsAfter(both, sol, 'firstName', 'blank first name').map(({ what }) => what)).toEqual([
    'lastName',
    'firstName',
  ]);
  expect(refusalsAfter(both, sol, 'lastName', null)).toEqual([]);
});

it('keeps a list of refusals the Mac can hand back whole: Swift leaves a null out', () => {
  const both = refusalsAfter(refusalsAfter([], sol, 'lastName', 'not saved'), sol, 'given', 'not saved');
  expect(both).toHaveLength(2);
  expect(JSON.stringify(both)).not.toContain('null');
  expect(refusalsLeft(both, { ...sol, lastName: 'Zimmer' }).map(({ what }) => what)).toEqual(['given']);
  expect(refusalsAfter(both, sol, 'number', null).map(({ what }) => what)).toEqual(['lastName']);
});
