/**
 * The new Class Settings' Students tab (features/class-settings/, data-api/classStudents.ts) against today's
 * (teacher/cm-students.ts): made-up classes through both give the same rows, order, words and counts, and the same
 * typing leaves the same class stored. Today's table also has three email columns, which the new app does not
 * (decided Dec 23, 2026). It goes when the old page does.
 */
import './setup.js';
import { parseHTML } from 'linkedom';
import { afterEach, expect, it, vi } from 'vitest';
import { readStudentChoices, readStudentRows, saveStudentDetail, setDesignation } from '../data-api/classStudents.ts';
import { readStudents } from '../data-api/students.ts';
import { says, studentBoxes, studentTable } from '../features/class-settings/model/students.ts';

const BOXES = studentBoxes();
/** Today's name for each box, and for the email boxes the new table leaves out. */
const COLS = { lastName: 'last', firstName: 'first', preferred: 'pref', pronouns: 'pron', number: 'num', born: 'dob' };
const EMAILS = ['email', 'g0', 'g1'];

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
const PLAIN = [pupil('s1', 'Rowan', 'Fairweather'), pupil('s2', 'Maya', 'Okonkwo-Reyes')];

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

/** Today's page on the class. The door is read before it opens, so nothing today's page mends is put down to the door. */
function openToday() {
  DashClassManager.resetState();
  DashClassManager.configure({ activeCourse: cid, onRender() {}, onCourseChange() {} });
  DashClassManager.openClassManager();
  CmStudents.cmRosterSort('lastName');
}

afterEach(() => vi.restoreAllMocks());

const attr = (el, name) => el?.getAttribute(name) ?? null;

/** Today's table as drawn: its headings, and each row's boxes, chips and tags. */
function todaysTable() {
  const { document: page } = parseHTML(`<main>${CmStudents._cmRosterHtml(cid)}</main>`);
  const boxes = row =>
    [...row.querySelectorAll('input[data-col]')].filter(box => !EMAILS.includes(attr(box, 'data-col')));
  return {
    heads: [...page.querySelectorAll('.cm-rs-head > span')].map(head => head.textContent.replace(' ↑', '')),
    sortedBy: page.querySelector('.cm-rs-sort[aria-pressed="true"]').textContent,
    pronouns: [...page.querySelectorAll('datalist option')].map(option => attr(option, 'value')),
    rows: [...page.querySelectorAll('.cm-rs-row')].map(row => ({
      id: attr(row, 'data-sid'),
      isShown: !row.hasAttribute('hidden'),
      boxes: boxes(row).map(box => ({
        col: attr(box, 'data-col'),
        value: box.type === 'checkbox' ? box.hasAttribute('checked') : attr(box, 'value'),
        label: attr(box, 'aria-label'),
        type: attr(box, 'type') ?? 'text',
        placeholder: attr(box, 'placeholder'),
      })),
      chips: [...row.querySelectorAll('.cm-rs-chip')].map(chip => ({
        text: chip.textContent,
        tip: attr(chip, 'title'),
        label: attr(chip, 'aria-label'),
      })),
      tags: [...row.querySelectorAll('.cm-iep-tag, .cm-mod-tag')].map(tag => tag.textContent),
      add: attr(row.querySelector('.cm-rs-add'), 'aria-label'),
    })),
  };
}

/** The same of the new table, from the door's rows and the page's words, as its parts put them on the screen. */
const newRows = order =>
  readStudentRows(cid, order).map(row => ({
    id: row.id,
    boxes: [
      ...BOXES.map(box => ({
        col: COLS[box.id],
        value: row[box.id],
        label: says(box.says, row),
        type: box.id === 'born' ? 'date' : 'text',
        placeholder: box.id === 'preferred' ? '—' : null,
      })),
      { col: 'ell', value: row.ell, label: says('English language learner', row), type: 'checkbox', placeholder: null },
    ],
    chips: row.designations.map(({ code, name }) => ({
      text: `${code} ${name} ×`,
      tip: `${code} — ${name}`,
      label: `Remove ${code} ${name}`,
    })),
    tags: [row.designations.some(d => d.iep) && 'IEP', row.designations.some(d => d.modified) && 'MOD'].filter(Boolean),
    add: says('Add a designation', row),
  }));

it.each([
  ['lastName', 'Last Name'],
  ['firstName', 'First Name'],
])('by %s, shows today’s rows in today’s order with today’s words (D1, D3, D10, D12, D14)', (order, head) => {
  open(CLASS);
  const rows = newRows(order);
  openToday();
  CmStudents.cmRosterSort(order);
  const today = todaysTable();
  expect(today.sortedBy).toBe(`${head} ↑`);
  expect(today.rows.map(({ isShown, ...row }) => (isShown ? row : null))).toEqual(rows);
  expect(today.rows).toHaveLength(CLASS.length);
  const emails = ['Student Email', 'Parent Email', 'Parent Email 2'];
  expect(today.heads.filter(each => !emails.includes(each))).toEqual([
    ...BOXES.map(box => box.head),
    'Designations',
    'ELL',
    '',
  ]);
  expect(today.pronouns).toEqual(readStudentChoices().pronouns);
});

it('puts the students in an order that is not the one they were stored in, either way (D3)', () => {
  open(CLASS);
  const ids = order => readStudentRows(cid, order).map(row => row.id);
  expect(ids('lastName')).toEqual(['s4', 's6', 's8', 's5', 's3', 's1', 's7', 's2'].map(sid));
  expect(ids('firstName')).toEqual(['s3', 's6', 's4', 's8', 's2', 's1', 's7', 's5'].map(sid));
});

it.each([
  [CLASS, '4 with designations · 2 ELL'],
  [PLAIN, ''],
])('counts designations and ELL as today’s note does, and says nothing of a class with neither (C4)', (all, note) => {
  open(all);
  expect(studentTable(readStudentRows(cid, 'lastName'), '', null).note).toBe(note);
  openToday();
  expect(CmStudents._cmRosterSummary(cid)).toBe(note);
});

it.each(['', 'fair', ' ABARA ', 'ro', 'zed', 'maya a', 'abara maya', 'é', 'e', 'o’n', '<b>', 'q', 'stu'])(
  'Find a Student, with %j typed, shows who today’s shows (C2)',
  typed => {
    open(CLASS);
    const found = studentTable(readStudentRows(cid, 'lastName'), typed, null).rows.map(row => row.id);
    openToday();
    CmStudents.cmRosterSearch(typed);
    const today = todaysTable().rows.filter(row => row.isShown);
    expect(found).toEqual(today.map(row => row.id));
    CmStudents.cmRosterSearch('');
  },
);

/** The class as `save` leaves it, in memory and on the device: the two must agree. Its ids are as short as they were
    given, so two classes compare. */
function storedAfter(save, begin = () => {}) {
  open(CLASS);
  begin();
  save();
  // A student kept in an old shape is read in today's, saved or not.
  const kept = JSON.parse(localStorage.getItem(`gb-students-${cid}`)).map(migrateStudent);
  expect(kept).toEqual(JSON.parse(JSON.stringify(getStudents(cid))));
  return JSON.parse(JSON.stringify(kept).replaceAll(`${cid}-`, ''));
}

it.each([
  ['lastName', 's1', '  Zimmer '],
  ['lastName', 's1', ''],
  ['lastName', 's5', 'de la Cruz '],
  ['firstName', 's2', 'Mäya <i>'],
  ['firstName', 's5', 'Zoë'],
  ['firstName', 's2', '   '],
  ['preferred', 's1', ''],
  ['preferred', 's5', ' Z '],
  ['pronouns', 's3', 'she/her'],
  ['pronouns', 's1', ' they/them '],
  ['number', 's2', ' 0042 '],
  ['born', 's2', ''],
  ['born', 's4', '2011-11-30'],
])('%s of %s, typed as %j, is stored as today’s box stores it (D4, D7, D8)', (detail, who, typed) => {
  let refusal;
  const stored = storedAfter(() => (refusal = saveStudentDetail(cid, sid(who), detail, typed)));
  let isRefused = false;
  const press = () => {
    const box = {
      dataset: { col: COLS[detail], sid: sid(who) },
      value: typed,
      checkValidity: () => true,
      classList: { add: name => (isRefused = name === 'cm-rs-bad'), remove() {} },
      closest: () => null,
    };
    CmStudents.cmRosterField(box);
  };
  expect(stored).toEqual(storedAfter(press, openToday));
  expect(refusal).toBe(isRefused ? 'blank first name' : null);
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

it.each([
  ['s2', true],
  ['s1', false],
  ['s1', true],
  ['s6', true],
])('ELL ticked for %s as %j is stored as today’s tick stores it (D9)', (who, checked) => {
  const stored = storedAfter(() => setDesignation(cid, sid(who), 'ELL', checked));
  const press = () => CmStudents.cmRosterEll({ dataset: { sid: sid(who) }, checked });
  expect(stored).toEqual(storedAfter(press, openToday));
});

it.each([
  ['s2', 'Q', true],
  ['s1', 'G', true],
  ['s7', 'R', true],
  ['s3', 'K', false],
  ['s1', 'Q', false],
  ['s7', 'H', false],
  ['s6', 'Q', true],
])('designation %s %s, given as %j, is stored as today’s chip and list store it (D10, D11)', (who, code, has) => {
  const stored = storedAfter(() => setDesignation(cid, sid(who), code, has));
  const press = () => CmStudents[has ? 'cmRosterDesigAdd' : 'cmRosterDesigRemove'](sid(who), code);
  expect(stored).toEqual(storedAfter(press, openToday));
});

it('offers the Ministry’s twelve designations, in today’s order and words (D11)', () => {
  const { designations } = readStudentChoices();
  expect(designations.map(({ code, name, iep, modified }) => [code, name, iep, modified])).toEqual(
    Object.entries(BC_DESIGNATIONS).map(([code, is]) => [code, is.name, is.iep, is.modified]),
  );
  expect(designations).toHaveLength(12);
});
