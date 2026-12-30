import { expect, it } from 'vitest';
import type { StudentRow } from '../../../data-api/classStudents.ts';
import { toStudentId } from '../../../data-api/ids.ts';
import { countPlan, planImport, wantedOf } from '../model/importPlan.ts';
import { rowsIn } from '../model/listCells.ts';
import { readColumns } from '../model/listColumns.ts';

const row = (firstName: string, lastName: string, number: string, pronouns = ''): StudentRow => ({
  id: toStudentId(firstName),
  key: firstName,
  fullName: `${firstName} ${lastName}`,
  lastName,
  firstName,
  preferred: '',
  pronouns,
  number,
  born: '2012-01-01',
  designations: [],
  ell: false,
});
const roster = [row('Rowan', 'Fairweather', '11', 'they/them'), row('Kit', 'Marsh', '12'), row('Amara', 'Osei', '13')];
const plan = (file: string, ticks = new Map<string, boolean>(), fixes = new Map()) =>
  planImport(readColumns(rowsIn(file)), fixes, { roster, withdrawn: [] }, ticks, new Map());

it('matches by number, then by name, and never offers to withdraw by itself (G15, G16, G18)', () => {
  const read = plan('Student Number,First Name,Last Name\n11,Ro,Fairweather\n,Kit,Marsh\n99,Priya,Kaur\n');
  expect(read.renamed.map(({ row: { firstName }, student }) => [firstName, student.firstName])).toEqual([
    ['Rowan', 'Ro'],
  ]);
  expect(read.added.map(({ student }) => student.firstName)).toEqual(['Priya']);
  expect(read.missing.map(({ row: { firstName }, isOn }) => [firstName, isOn])).toEqual([['Amara', false]]);
  expect(countPlan(read)).toEqual({ added: 1, renamed: 1, updated: 0, withdrawn: 0, returned: 0 });
  expect(wantedOf(read).withdrawn).toEqual([]);
});

it('clears nothing with a blank, and keeps pronouns on file over a Gender column (F20, G17)', () => {
  const read = plan('Name,Gender,DOB,Designations\nRowan Fairweather,F,,P\nKit Marsh,M,,\n');
  expect(wantedOf(read).changed).toEqual([
    { id: 'Rowan', details: {}, codes: ['P'] },
    { id: 'Kit', details: { pronouns: 'he/him' }, codes: [] },
  ]);
});

it('saves only what is ticked, and gives a repeated number to its first row (G12, G19)', () => {
  const file = 'Student Number,Name\n70,Priya Kaur\n70,Leo Martin\n';
  const read = plan(file, new Map([['added-2', false]]));
  expect(wantedOf(read).added.map(({ firstName, number }) => [firstName, number])).toEqual([['Leo', '']]);
  const fixed = plan(file, new Map(), new Map([[3, { number: '71' }]]));
  expect(fixed.troubles).toEqual([]);
  expect(wantedOf(fixed).added.map(({ number }) => number)).toEqual(['70', '71']);
});

it('leaves a row with no name out until one is typed (G13)', () => {
  const file = 'Name,Student Number\n,55\n';
  expect(plan(file)).toMatchObject({ added: [], unnamed: [{ line: 2, cells: ['55'] }] });
  expect(plan(file, new Map(), new Map([[2, { name: 'Kaur, Priya' }]])).added[0]?.student.firstName).toBe('Priya');
});

it('keeps two students of one name apart by their numbers, so neither takes the other’s record (G15)', () => {
  const read = plan('Student Number,Name\n21,Kit Marsh\n12,Kit Marsh\n');
  expect(read.updated).toEqual([]);
  expect(wantedOf(read).added.map(({ firstName, number }) => [firstName, number])).toEqual([['Kit', '21']]);
  // The same student listed again, with no number, is not another.
  expect(wantedOf(plan('Student Number,Name\n12,Kit Marsh\n,Kit Marsh\n')).added).toEqual([]);
});

/** Ash has Elm’s number on file, and Elm has `elm`. */
const mixed = (elm: string, file: string, ticks = new Map<string, boolean>()) =>
  planImport(
    readColumns(rowsIn(`First Name,Last Name,Student Number,Date of Birth\n${file}`)),
    new Map(),
    { roster: [row('Ash', 'Lake', '222'), row('Elm', 'Ray', elm)], withdrawn: [] },
    ticks,
    new Map(),
  );
const RIGHT = 'Ash,Lake,111,2012-03-03\nElm,Ray,222,2012-04-04\n';

it.each([
  ['their numbers are the wrong way round', '111'],
  ['one has the other’s number, and the other has none', ''],
])('puts no student’s grades under a classmate’s name by itself, where %s', (_, elm) => {
  expect(wantedOf(mixed(elm, RIGHT))).toEqual({ added: [], changed: [], returned: [], withdrawn: [] });
});

it('adds nobody a second time while their row waits, under a longer name too', () => {
  const file = 'Ashley,Lake,111,2012-03-03\nElmer,Ray,222,2012-04-04\n';
  expect(wantedOf(mixed('', file))).toEqual({ added: [], changed: [], returned: [], withdrawn: [] });
});

it('renames to a classmate’s name once the teacher ticks it, with all the file has for them', () => {
  expect(wantedOf(mixed('', RIGHT, new Map([['renamed-Ash', true]])))).toMatchObject({
    added: [{ firstName: 'Ash', number: '111' }],
    changed: [{ id: 'Ash', details: { firstName: 'Elm', lastName: 'Ray', born: '2012-04-04' } }],
  });
});

it('still renames by itself where the name is nobody else’s, though the file lists the student twice', () => {
  const file = 'Student Number,Name\n12,Kitty Marsh\n12,Kitty Marsh\n';
  expect(wantedOf(plan(file)).changed).toMatchObject([{ id: 'Kit', details: { firstName: 'Kitty' } }]);
});

it('takes no name another row of the file has, though the class doesn’t', () => {
  expect(wantedOf(plan('Student Number,Name\n12,Priya Kaur\n70,Priya Kaur\n'))).toMatchObject({
    added: [{ firstName: 'Priya', number: '70' }],
    changed: [],
  });
});

it('keeps a student’s name where the file has it on another row, though the new one is nobody’s yet', () => {
  // Kit has Priya's number on file, and Priya is new.
  expect(wantedOf(plan('Student Number,Name\n12,Priya Kaur\n70,Kit Marsh\n'))).toMatchObject({
    added: [],
    changed: [],
  });
});

it('renames one of two students with one name, where the other’s row is theirs', () => {
  const two = [row('Kit', 'Marsh', '12'), { ...row('Kit', 'Marsh', '21'), id: toStudentId('Kit 2'), key: 'Kit 2' }];
  const list = readColumns(rowsIn('Student Number,Name\n12,Kit Marsh\n21,Christopher Marsh\n'));
  const read = planImport(list, new Map(), { roster: two, withdrawn: [] }, new Map(), new Map());
  expect(wantedOf(read).changed).toMatchObject([{ id: 'Kit 2', details: { firstName: 'Christopher' } }]);
});

/** Who the file renames by itself: "Ash is Elm Ray". */
function renames(students: readonly StudentRow[], file: string, gone: readonly string[] = []): readonly string[] {
  const list = readColumns(rowsIn(`First Name,Last Name,Student Number,Preferred Name\n${file}`));
  const withdrawn = gone.map(name => ({ id: toStudentId(name), name, number: '111', when: '2026-10-20' }));
  const read = planImport(list, new Map(), { roster: students, withdrawn }, new Map(), new Map());
  return wantedOf(read).changed.flatMap(({ id, details: { firstName, lastName } }) =>
    firstName ? [`${id} is ${firstName} ${lastName}`] : [],
  );
}
const [ash, elm] = [row('Ash', 'Lake', '222'), row('Elm', 'Ray', '111')];
const [bill, tom] = [row('Bill', 'Lee', '222'), row('Tom', 'Lee', '111')];

it.each([
  ['a withdrawn student has the name', renames([ash], 'Elm,Ray,222\n', ['Elm Ray'])],
  ['a withdrawn student has the last name', renames([bill], 'Thomas,Lee,222\n', ['Tom Lee'])],
  ['the file has longer names than the class', renames([ash, elm], 'Ashley,Lake,111\nElmer,Ray,222\n')],
  ['two classmates have one last name', renames([bill, tom], 'William,Lee,111\nThomas,Lee,222\n')],
  ['a classmate with the last name isn’t in the file', renames([bill, tom], 'Thomas,Lee,222\n')],
  ['a withdrawn student has their number', renames([bill], 'William,Lee,111\nThomas,Lee,222\n', ['Tom Lee'])],
  [
    'one first name starts another',
    renames([row('Jo', 'Lee', '222'), row('John', 'Lee', '111')], 'Joanna,Lee,111\nJohnathan,Lee,222\n'),
  ],
  [
    'a first name starts two in the file',
    renames([row('Al', 'Singh', '222'), row('Jas', 'Singh', '111')], 'Alan,Singh,111\nAlisha,Singh,222\n'),
  ],
  [
    'the class has only the start of a last name',
    renames([row('Emma', 'C', '222'), row('Emma', 'Ch', '111')], 'Emma,Cole,111\nEmma,Chen,222\n'),
  ],
  ['the class has only a last name', renames([row('Lee', '', '222'), tom], 'William,Lee,111\nThomas,Lee,222\n')],
  [
    'the class has only what they are called',
    renames(
      [{ ...row('Bill', 'Lee', '222'), firstName: '', preferred: 'Bill' }, tom],
      'William,Lee,111\nThomas,Lee,222\n',
    ),
  ],
  [
    'two students share part of a last name',
    renames([row('Gita', 'Fern', '222'), row('Theo', 'Fern-Ray', '111')], 'Geeta,Fern,111\nMatthew,Fern-Ray,222\n'),
  ],
  [
    'two students share a last name that grew for one',
    renames([row('Gita', 'Fern', '222'), row('Theo', 'Fern', '111')], 'Geeta,Fern,111\nMatthew,Fern-Ray,222\n'),
  ],
  [
    'a longer last name is another student’s',
    renames([bill, row('Tom', 'Lee-Ray', '111')], 'William,Lee,111\nThomas,Lee-Ray,222\n'),
  ],
  ['a withdrawn student has a longer last name', renames([bill], 'Thomas,Lee-Ray,222\n', ['Tom Lee-Ray'])],
  ['a withdrawn student has part of the last name', renames([bill], 'Thomas,Lee-Ray,222\n', ['Tom Ray'])],
  [
    'a new student shares one word of the last name',
    renames([row('Bill', 'Kaur', '222')], 'Thomas,Kaur Sidhu,222\nWilliam,Kaur Gill,111\n'),
  ],
  [
    'a new student has the other word of the last name',
    renames([row('Bill', 'Kaur Gill', '222')], 'Thomas,Gill,222\nWilliam,Kaur,111\n'),
  ],
  ['a new student has the last name', renames([bill], 'William,Lee,111\nThomas,Lee,222\n')],
])('gives no student somebody else’s name by itself, where %s', (_, found) => {
  expect(found).toEqual([]);
});

it('gives a student a longer name, a new last name or a legal first name by itself', () => {
  expect(renames([ash, elm], 'Ashley,Lake,222\nElm,Stone,111\n')).toEqual(['Ash is Ashley Lake', 'Elm is Elm Stone']);
  expect(renames([bill, tom], 'William,Lee,222\nTom,Lee,111\n')).toEqual(['Bill is William Lee']);
  // "Fern" is still there in "Fern-Ray", whatever the first name.
  const gita = row('Gita', 'Fern', '222');
  expect(renames([gita, ash], 'Geeta,Fern-Ray,222\n')).toEqual(['Gita is Geeta Fern-Ray']);
  expect(renames([row('Gita', 'Fern-Ray', '222'), ash], 'Geeta,Fern,222\n')).toEqual(['Gita is Geeta Fern']);
  expect(renames([row('Gita', 'Fern Ray', '222'), ash], 'Geeta,Fern-Ray,222\n')).toEqual(['Gita is Geeta Fern-Ray']);
  expect(renames([row('Gita', 'Van Dyk', '222'), ash], 'Geeta,VanDyk,222\n')).toEqual(['Gita is Geeta VanDyk']);
  expect(renames([row('Gita', 'De Silva', '222')], 'Geeta,De Souza,222\n')).toEqual([]);
  // What they are called says who they are.
  const legal = 'William,Lee,222,Bill\nThomas,Lee,111,Tom\n';
  expect(renames([bill, tom], legal)).toEqual(['Bill is William Lee', 'Tom is Thomas Lee']);
  expect(renames([{ ...row('William', 'Lee', '222'), preferred: 'Bill' }, tom], 'Bill,Lee,222\n')).toEqual([
    'William is Bill Lee',
  ]);
});
