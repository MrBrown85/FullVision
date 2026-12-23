/**
 * The new Class Settings' Students tab (features/class-settings/, data-api/classStudents.ts) against today's
 * (teacher/cm-students.ts): made-up classes through both give the same rows, order, words and counts, and the same
 * typing leaves the same class stored. Today's table also has three email columns, which the new app does not
 * (decided Dec 23, 2026). It goes when the old page does.
 */
import './setup.js';
import { parseHTML } from 'linkedom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  addStudent,
  DESIGNATIONS,
  PRONOUNS,
  readStudentRows,
  saveStudentDetail,
  setDesignation,
  SUPPORTS,
} from '../data-api/classStudents.ts';
import { readStudents } from '../data-api/students.ts';
import { BOXES, found, says, studentsNote } from '../features/class-settings/model/students.ts';
import { CID, signIn, UUID } from './helpers/signed-in-class.js';
import { settle } from './helpers/fake-supabase.js';

const C1 = 'c1';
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

function open(students, cid = C1) {
  saveCourses({ [cid]: { id: cid, name: 'Science 8' } });
  localStorage.setItem(`gb-students-${cid}`, JSON.stringify(students));
  delete _cache.students[cid];
  DashClassManager.resetState();
  DashClassManager.configure({ activeCourse: cid, onRender() {}, onCourseChange() {} });
  DashClassManager.openClassManager();
  CmStudents.cmRosterSort('lastName');
}

beforeEach(() => open(CLASS));
afterEach(() => vi.useRealTimers());

const attr = (el, name) => el?.getAttribute(name) ?? null;

/** Today's table as drawn: its headings, and each row's boxes, chips and tags. */
function todaysTable() {
  const { document: page } = parseHTML(`<main>${CmStudents._cmRosterHtml(C1)}</main>`);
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
  readStudentRows(C1, order).map(row => ({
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
  CmStudents.cmRosterSort(order);
  const today = todaysTable();
  expect(today.sortedBy).toBe(`${head} ↑`);
  expect(today.rows.map(({ isShown: _, ...row }) => row)).toEqual(newRows(order));
  expect(today.rows).toHaveLength(CLASS.length);
  const emails = ['Student Email', 'Parent Email', 'Parent Email 2'];
  expect(today.heads.filter(each => !emails.includes(each))).toEqual([
    ...BOXES.map(box => box.head),
    'Designations',
    'ELL',
    '',
  ]);
  expect(today.pronouns).toEqual(PRONOUNS);
});

it('puts the students in an order that is not the one they were stored in, either way (D3)', () => {
  const ids = order => readStudentRows(C1, order).map(row => row.id);
  expect(ids('lastName')).toEqual(['s4', 's6', 's8', 's5', 's3', 's1', 's7', 's2']);
  expect(ids('firstName')).toEqual(['s3', 's6', 's4', 's8', 's2', 's1', 's7', 's5']);
});

it('counts designations and ELL as today’s note does, and says nothing of a class with neither (C4)', () => {
  expect(studentsNote(readStudentRows(C1, 'lastName'))).toBe(CmStudents._cmRosterSummary(C1));
  expect(CmStudents._cmRosterSummary(C1)).toBe('4 with designations · 2 ELL');
  open(PLAIN);
  expect(studentsNote(readStudentRows(C1, 'lastName'))).toBe(CmStudents._cmRosterSummary(C1));
  expect(CmStudents._cmRosterSummary(C1)).toBe('');
});

it.each(['', 'fair', ' ABARA ', 'ro', 'zed', 'maya a', 'abara maya', 'é', 'e', 'o’n', '<b>', 'q', 'stu'])(
  'Find a Student, with %j typed, shows who today’s shows (C2)',
  typed => {
    CmStudents.cmRosterSearch(typed);
    const today = todaysTable()
      .rows.filter(row => row.isShown)
      .map(row => row.id);
    expect(found(readStudentRows(C1, 'lastName'), typed).map(row => row.id)).toEqual(today);
    CmStudents.cmRosterSearch('');
  },
);

/** The class as `save` leaves it, in memory and on the device: the two must agree. */
function storedAfter(save, students = CLASS) {
  open(students);
  save();
  // A student kept in an old shape is read in today's, saved or not.
  const kept = JSON.parse(localStorage.getItem(`gb-students-${C1}`)).map(migrateStudent);
  expect(kept).toEqual(JSON.parse(JSON.stringify(getStudents(C1))));
  return kept;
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
])('%s of %s, typed as %j, is stored as today’s box stores it (D4, D7, D8)', (detail, sid, typed) => {
  let isRefused = false;
  const box = {
    dataset: { col: COLS[detail], sid },
    value: typed,
    checkValidity: () => true,
    classList: { add: name => (isRefused = name === 'cm-rs-bad'), remove() {} },
    closest: () => null,
  };
  const today = storedAfter(() => CmStudents.cmRosterField(box));
  let refusal;
  const stored = storedAfter(() => (refusal = saveStudentDetail(C1, sid, detail, typed)));
  expect(stored).toEqual(today);
  expect(refusal).toBe(isRefused ? 'blank first name' : null);
  // A refused box goes back to what was saved.
  if (isRefused) expect(box.value).toBe(readStudentRows(C1, 'lastName').find(row => row.id === sid)[detail]);
});

it('refuses only a blank first name (D7)', () => {
  expect(BOXES.map(box => saveStudentDetail(C1, 's1', box.id, '  '))).toEqual([
    null,
    'blank first name',
    null,
    null,
    null,
    null,
  ]);
  expect(readStudentRows(C1, 'lastName').find(row => row.id === 's1')).toMatchObject({
    firstName: 'Rowan',
    lastName: '',
    fullName: 'Rowan',
    pronouns: '',
  });
});

it('a changed last name moves the student wherever the class is sorted by it (D8)', () => {
  const lastNames = () => readStudents(C1, 'lastName').map(student => student.lastName);
  expect(lastNames().at(-1)).toBe('Okonkwo-Reyes');
  saveStudentDetail(C1, 's6', 'lastName', 'Zimmer');
  expect(lastNames().at(-1)).toBe('Zimmer');
  expect(getStudents(C1).find(student => student.id === 's6').sortName).toBe('Zimmer Élodie');
});

it.each([
  ['s2', true],
  ['s1', false],
  ['s1', true],
  ['s6', true],
])('ELL ticked for %s as %j is stored as today’s tick stores it (D9)', (sid, checked) => {
  const today = storedAfter(() => CmStudents.cmRosterEll({ dataset: { sid }, checked }));
  expect(storedAfter(() => setDesignation(C1, sid, 'ELL', checked))).toEqual(today);
});

it.each([
  ['s2', 'Q', true],
  ['s1', 'G', true],
  ['s7', 'R', true],
  ['s3', 'K', false],
  ['s1', 'Q', false],
  ['s7', 'H', false],
  ['s6', 'Q', true],
])('designation %s %s, given as %j, is stored as today’s chip and list store it (D10, D11)', (sid, code, has) => {
  const today = storedAfter(() =>
    has ? CmStudents.cmRosterDesigAdd(sid, code) : CmStudents.cmRosterDesigRemove(sid, code),
  );
  expect(storedAfter(() => setDesignation(C1, sid, code, has))).toEqual(today);
});

it('offers the Ministry’s twelve designations, and ELL apart from them, in today’s order and words (C5, D11)', () => {
  const plain = all => Object.entries(all).map(([code, { name, desc }]) => ({ code, name, about: desc }));
  const less = all => all.map(({ code, name, about }) => ({ code, name, about }));
  expect(less(DESIGNATIONS)).toEqual(plain(BC_DESIGNATIONS));
  expect(less(SUPPORTS)).toEqual(plain(SUPPORT_FLAGS));
  expect(DESIGNATIONS).toHaveLength(12);
  expect(SUPPORTS.map(each => each.code)).toEqual(['ELL']);
});

/** What Add Student's boxes hold, by today's id for each. */
const FORM = {
  'cm-add-first': ' Tamsin ',
  'cm-add-last': ' Achterberg ',
  'cm-add-pref': ' Tam ',
  'cm-add-pro': ' xe/xem ',
  'cm-add-num': ' STU-900 ',
  'cm-add-dob': '2012-06-07',
  'cm-add-email': '',
};
const TYPED = {
  firstName: ' Tamsin ',
  lastName: ' Achterberg ',
  preferred: ' Tam ',
  pronouns: ' xe/xem ',
  number: ' STU-900 ',
  born: '2012-06-07',
  designations: ['ELL', 'Q', 'A'],
};

/** Today's Add Student, saved with `form` in its boxes and `ticked` among its designations. */
function addToday(form, ticked) {
  const before = { byId: document.getElementById, all: document.querySelectorAll };
  document.getElementById = id => (id in form ? { value: form[id], style: {}, focus() {} } : before.byId(id));
  document.querySelectorAll = asked =>
    asked === '.cm-desig-check:checked' ? ticked.map(value => ({ value })) : before.all(asked);
  try {
    CmStudents.cmSaveStudent(false);
  } finally {
    Object.assign(document, { getElementById: before.byId, querySelectorAll: before.all });
  }
}

it('adds a student as today’s form does, enrolled on the class’s own day (C5, C7, C10)', () => {
  // Late evening in BC, already the next day by UTC.
  vi.useFakeTimers({ now: new Date('2027-01-15T06:30:00Z') });
  const less = students => students.map(({ id: _, ...student }) => student);
  const today = storedAfter(() => addToday(FORM, ['A', 'Q', 'ELL']));
  const stored = storedAfter(() => expect(addStudent(C1, TYPED)).toBeNull());
  expect(less(stored)).toEqual(less(today));
  expect(stored).toHaveLength(CLASS.length + 1);
  expect(stored.at(-1)).toMatchObject({
    firstName: 'Tamsin',
    pronouns: 'xe/xem',
    designations: ['A', 'Q', 'ELL'],
    enrolledDate: '2027-01-14',
    sortName: 'Achterberg Tamsin',
  });
  expect(readStudentRows(C1, 'lastName').map(row => row.fullName)[3]).toBe('Tamsin Achterberg');
});

it('needs only a first name, and adds nobody without one (C6)', () => {
  const only = { ...TYPED, lastName: '', preferred: '', pronouns: '', number: '', born: '', designations: [] };
  const today = storedAfter(() => addToday({ ...FORM, 'cm-add-first': '  ' }, []));
  expect(today).toHaveLength(CLASS.length);
  expect(storedAfter(() => expect(addStudent(C1, { ...TYPED, firstName: '  ' })).toBe('blank first name'))).toEqual(
    today,
  );
  expect(storedAfter(() => expect(addStudent(C1, only)).toBeNull()).at(-1)).toMatchObject({
    firstName: 'Tamsin',
    lastName: '',
    sortName: 'Tamsin',
  });
});

it('a student added and changed before the server has them is sent once, by the server’s id (C11)', async () => {
  const { fake, callsTo, sendAll, signOut } = signIn();
  localStorage.setItem(`gb-students-${CID}`, '[]');
  fake.hold();
  addStudent(CID, TYPED);
  addStudent(CID, { ...TYPED, firstName: 'Bram' });
  const [tamsin] = readStudentRows(CID, 'firstName').filter(row => row.firstName === 'Tamsin');
  // The two are on their way, and not yet answered.
  await settle();
  saveStudentDetail(CID, tamsin.id, 'pronouns', 'she/her');
  setDesignation(CID, tamsin.id, 'G', true);
  await fake.release();
  await sendAll();
  expect(callsTo('create_student_and_enroll').map(sent => sent.p_first_name)).toEqual(['Tamsin', 'Bram']);
  const [now] = readStudentRows(CID, 'firstName').filter(row => row.firstName === 'Tamsin');
  expect(tamsin.id).not.toMatch(UUID);
  expect(now.id).toMatch(UUID);
  expect(now.pronouns).toBe('she/her');
  expect(now.designations.map(each => each.code)).toEqual(['A', 'Q', 'G']);
  expect(JSON.stringify(fake.calls)).not.toContain(tamsin.id);
  expect(callsTo('update_student')).toEqual([expect.objectContaining({ p_patch: { pronouns: 'she/her' } })]);
  expect(callsTo('update_enrollment')).toEqual([
    expect.objectContaining({ p_id: now.id, p_patch: { designations: ['A', 'Q', 'ELL', 'G'] } }),
  ]);
  signOut();
});
