/**
 * Reading a class list file in the new Class Settings (features/class-settings/model/list*.ts) against today's reader
 * (teacher/cm-roster-file.ts, cm-roster-dates.ts, cm-import-pronouns.ts): every cell, every column's guess, every date
 * and every student the same, on files written to be awkward and on files fast-check makes up. One thing differs on
 * purpose: no email address is brought in. It goes when the old page does.
 */
import './setup.js';
import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import { CmImportPronouns } from '../teacher/cm-import-pronouns.ts';
import { CmRosterFile } from '../teacher/cm-roster-file.ts';
import { rowsIn } from '../features/class-settings/model/listCells.ts';
import { readColumns } from '../features/class-settings/model/listColumns.ts';
import { studentsIn } from '../features/class-settings/model/listStudents.ts';

const NAMES = {
  studentNumber: 'number',
  dateOfBirth: 'born',
  parentEmail: 'email',
  parentEmail2: 'email',
};
const KNOWN_BY = { header: 'heading', guess: 'guess', order: 'place' };
const ORDERS = { mdy: 'month', dmy: 'day', ask: 'ask' };

function today(text) {
  const cells = CmRosterFile.parseRosterCsv(text).map(row => ({ line: row.line, cells: [...row] }));
  const table = CmRosterFile.rosterImportTable(text);
  const { rows, problems, unnamed, waiting } = CmRosterFile.rosterRowsFromTable(table);
  // A number two rows share is taken off the second. That is part of checking the list, which the new page can't do yet.
  for (const { kind, p, value } of problems) if (kind === 'number') p.studentNumber = value;
  CmImportPronouns.suggest(rows, {});
  return {
    cells,
    isMyEd: table.myEd,
    columns: table.map.map((field, i) => ({
      heading: table.headers[i],
      holds: NAMES[field] ?? (field || null),
      knownBy: KNOWN_BY[table.how[i]] ?? null,
      mayBeDesignations: table.suggest[i] === 'designations',
      dates: ORDERS[table.dateOrder[i]] ?? null,
    })),
    students: rows.map(row => ({
      line: row.line,
      firstName: row.firstName ?? '',
      lastName: row.lastName ?? '',
      preferred: row.preferred ?? '',
      pronouns: row.pronouns ?? '',
      isFromGender: !!row.pronounsFromGender,
      number: row.studentNumber ?? '',
      born: row.dateOfBirth ?? '',
      codes: row.designations ?? [],
    })),
    unnamed: unnamed.map(({ line }) => line),
    dates: problems.filter(({ kind }) => kind === 'date').map(({ line, value }) => [line, value]),
    codes: problems.filter(({ kind }) => kind === 'code').map(({ line, value }) => [line, value]),
    waiting: Object.values(waiting).reduce((sum, count) => sum + count, 0),
  };
}

function ours(text) {
  const cells = rowsIn(text);
  const list = readColumns(cells);
  const { students, leftOut, unnamed } = studentsIn(list);
  const left = kind => leftOut.filter(({ what }) => what === kind).map(({ line, text: value }) => [line, value]);
  return {
    cells,
    isMyEd: list.isMyEd,
    columns: list.columns,
    students,
    unnamed,
    dates: left('date'),
    codes: left('code'),
    waiting: left('date that waits').length,
  };
}

const FILES = {
  'MyEd headings in another order (F13, F17)':
    'Pupil #,Usual First Name,Homeroom,Legal Surname,Gender,Legal First Name,Date of birth (mm/dd/yyyy),Student Email\r\n' +
    '1234567,,12A,Fairweather,F,Rowan,05/06/2012,r.f@school.example\r\n' +
    '1234568,Kit,12A,Marsh,X,Christopher,11/12/2012,k.m@school.example\r\n',
  'tabs (F11)': 'Name\tDOB\nMarsh, Kit\t2012-05-15\nRowan Fairweather\tSept 5th, 2012\n',
  'doubled quotes, commas and line ends in a cell (F11)':
    'First Name,Last Name,Goes By\n"Rowan ""Ro""",Fairweather,"Ro, or\r\nRowan"\n"""Kit""",Marsh,""\n  "K",M,x"y"\n',
  'a hidden mark at the start (F11)': '\uFEFFLast Name,First Name\nMarsh,Kit\n',
  'blank rows, and a last line with no end (F11, F12)': 'Name\n\n,,\nKit Marsh\r\n\r\nRowan Fairweather',
  'dates that could go either way (F17)': 'Name,Birthday\nKit Marsh,5/6/2012\nRowan Fairweather,1/3/12\n',
  'dates that prove the day comes first (F17)': 'Name,Birthday\nKit Marsh,5/6/2012\nRowan Fairweather,22/3/98\n',
  'dates that prove both, so neither (F17)': 'Name,Birthday\nKit Marsh,5/26/2012\nRowan Fairweather,22/3/2012\n',
  'the heading’s order when dates prove none (F17)': 'Name,Birthday (dd-mm-yy)\nKit Marsh,5/6/2012\n',
  'dates that are no real day (F18)':
    'Name,DOB\nA B,2012-02-30\nC D,31 April 2012\nE F,2/29/2011\nG H,2/29/2012\nI J,13/13/2012\nK L,soon\nM N,0/0/2012\n',
  'dates in every way they are written (F22)':
    'Name,DOB\nA B,2012-05-15\nC D,May 15 2012\nE F,15 May 2012\nG H,5/15/2012\nI J,"Sept. 1st, 2012"\nK L,2012/5/1\nM N,3 dec 2011\nO P,5/15/99\n',
  'a column of emails under a heading no one knows (F14)':
    'Name,Reach\nKit Marsh,k@home.example\nRowan Fairweather,r@school.example\n',
  'more columns of emails than today has places for (F14)':
    'Name,One,Two,Three,Four\nKit Marsh,a@h.example,b@h.example,c@h.example,d@h.example\n',
  'only the parents’ places filled, and a column of two addresses (F14)':
    'Parent 2 Email,Thing,Ref 2\n,"k@a.example, m@b.example","k@a.example, m@b.example"\n',
  'only the parents’ places filled, and addresses at two schools (F14)':
    'Parent Email,Parent 2 Email,Thing\n,,k@a.example\n,,m@b.example\n',
  'only the parents’ places filled, and a heading that says home (F14)':
    'Parent Email,Parent 2 Email,Home\n,,k@a.example\n,,m@a.example\n',
  'only the parents’ places filled, and home mail (F14)': 'Parent Email,Parent 2 Email,Thing\n,,k.marsh@gmail.com\n',
  'two addresses in a cell (F14)': 'Name,Home\nKit Marsh,"a@home.example; b@home.example"\n',
  'unknown headings, guessed from the values (F14)':
    'Learner,Ref,When,Says,Codes,Notes\n"Marsh, Kit",AB-1234,2012-05-15,they/them,"Q, G",Likes 1 thing\n"Fairweather, Rowan",AB-1235,2011-01-02,she/her,P,\n',
  'a number that repeats is no student number (F14)': 'Name,Thing\nA B,100\nC D,100\nE F,100\nG H,101\n',
  'one code in every row is a block (F14)': 'Name,Thing\nA B,C\nD E,C\n',
  'designations with one that isn’t (F14)': 'Name,Designations\nA B,"Q;zz ell"\nC D,Q/Q\n',
  'no headings, seven columns and one more (F15)':
    'Kit,Marsh,Kit,they/them,1234567,2012-05-15,k@school.example,extra\nRowan,Fairweather,,,1234568,,,\n',
  'no headings, four columns (F15)': 'Kit,Marsh,,he/him\n',
  'no headings, one column (F15, F16)': '"Marsh, Kit, Junior"\nRowan Fairweather Lee\nCher\n',
  'ELL, said every way (F19)':
    'Name,ELL\nA B,yes\nC D,Y\nE F,true\nG H,1\nI J,x\nK L,ESL\nM N,no\nO P,\nQ R,Yes please\n',
  'a Gender column, and a Pronouns column that wins (F20)':
    'Name,Gender,Pronouns\nA B,M,\nC D,female,\nE F,X,\nG H,M,she/her\nI J,U,\n',
  'no names (F21)': 'Pupil #,Homeroom\n1234567,12A\n,\n1234568,12B\n',
  'a full name and a first name': 'Student,First Name,Last\n"Marsh, Christopher",Kit,\n,,\n"Fairweather, Rowan",,Lee\n',
  'the same column twice': 'First,First Name,Last,DOB,Birthday\nKit,,Marsh,2012-01-02,2012-02-30\nA,B,C,,2011-01-01\n',
  'headings alone': 'First Name,Last Name\n',
  nothing: '',
  'only blank rows': '\n,,\n\r\n',
  'words over words': 'Colour,Animal\nred,fox\n',
};

/** Whether today has no place left for a column of addresses: all three are filled, or the parents' two are and the
    column can't be the student's own (teacher/cm-roster-file.ts, _rosterGuess). */
function hasNoPlace(filled, heading, values) {
  if (!filled.includes('parentEmail') || !filled.includes('parentEmail2')) return false;
  const hasTwoInACell = values.some(value => /[\s,;]/.test(value));
  const isAtOneSchool =
    new Set(values.map(value => value.split('@')[1].toLowerCase())).size === 1 && !values.some(isHomeMail);
  const isParents = /parent|guardian|family|home|contact/i.test(heading);
  return filled.includes('email') || hasTwoInACell || !isAtOneSchool || isParents;
}
const isHomeMail = value => value.toLowerCase().endsWith('@gmail.com');

/** Every field of both. The one difference is named here, and held to what it is: today leaves a column of addresses
    unknown when it has no place for it. The new page knows every one, so that it can be left out. */
function expectSame(text) {
  const [now, before] = [ours(text), today(text)];
  const filled = CmRosterFile.rosterImportTable(text).map;
  now.columns.forEach(({ heading, holds, knownBy }, at) => {
    const old = before.columns[at];
    if (holds !== 'email' || knownBy !== 'guess' || old.holds !== null) return;
    const values = now.cells.slice(1).flatMap(({ cells }) => cells[at] || []);
    expect(hasNoPlace(filled, heading, values), heading).toBe(true);
    Object.assign(old, { holds, knownBy });
  });
  expect(now).toEqual(before);
}

const FIVE = FILES['more columns of emails than today has places for (F14)'];

it('leaves out a fourth column of email addresses, known as email (F14, F23)', () => {
  expect(ours(FIVE).columns.map(({ holds }) => holds)).toEqual(['fullName', 'email', 'email', 'email', 'email']);
  expect(JSON.stringify(ours(FIVE).students)).not.toContain('@');
});

it('today keeps no address from a fourth column', () => {
  const table = CmRosterFile.rosterImportTable(FIVE);
  expect(table.map).toEqual(['fullName', 'email', 'parentEmail', 'parentEmail2', '']);
  const { rows } = CmRosterFile.rosterRowsFromTable(table);
  expect(JSON.stringify(rows)).toContain('c@h.example');
  expect(JSON.stringify(rows)).not.toContain('d@h.example');
});

it.each(Object.entries(FILES))('reads the same: %s', (_what, text) => {
  expectSame(text);
});

it('compares files that say something, not only blank ones', () => {
  expect(ours(FILES['MyEd headings in another order (F13, F17)'])).toMatchObject({
    isMyEd: true,
    students: [{ line: 2, firstName: 'Rowan', lastName: 'Fairweather', born: '2012-05-06', pronouns: 'she/her' }, {}],
  });
});

const pick = (...of) => fc.constantFrom(...of);
const HEADING = pick('Name', 'First Name', 'LAST_NAME', 'Usual First Name', 'Pupil #', 'DOB', 'Date of birth (dd/mm/yyyy)', 'Birthday (mm-dd-yy)', 'Email', 'Parent 2 Email', 'Special Ed', 'ELL status', 'Sex', 'Pronoun', 'Homeroom', 'Block', '', '-', '#', 'Thing', 'Contact (home)', 'Ref 2'); // prettier-ignore
const CELL = pick('', ' ', 'Kit Marsh', 'Marsh, Kit', 'Kit', '1234567', 'AB-123', '5/6/2012', '13/2/12', '2/13/12', '30/30/2012', '2012-2-30', '2012.05.15', '15 May 2012', 'Mai 15 2012', 'May 32 2012', 'k@a.example', 'k@a.example, m@b.example', 'k@', 'Q', 'q,p', 'ELL', 'yes', 'M', 'F', 'female', 'x', 'they/them', 'she / her', '-', '/', ',', '.', '#', '@', '"', 'a"b', 'two\nlines', '\ta', 'é’s'); // prettier-ignore
const quoted = cell => (/["\n,\t]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell);

it('reads the same on files made up of all of these, and on any text at all', async () => {
  const { FC_RUNS = 400, FC_SEED } = process.env;
  const runs = { numRuns: Number(FC_RUNS), ...(FC_SEED && { seed: Number(FC_SEED) }) };
  const file = fc
    .tuple(
      fc.boolean(),
      fc.array(HEADING, { minLength: 1, maxLength: 8 }),
      fc.array(fc.array(CELL, { maxLength: 9 }), { maxLength: 6 }),
      pick(',', '\t'),
      pick('\n', '\r\n'),
    )
    .map(([hasHeadings, headings, rows, between, end]) =>
      [...(hasHeadings ? [headings] : []), ...rows].map(row => row.map(quoted).join(between)).join(end),
    );
  await fc.assert(
    fc.property(file, text => {
      expectSame(text);
    }),
    runs,
  );
  const marks = fc.string({ unit: pick('"', ',', '\t', '\n', '\r', ' ', 'a', '1', '@', '/'), maxLength: 40 });
  await fc.assert(
    fc.property(marks, text => {
      expect(rowsIn(text)).toEqual(today(text).cells);
    }),
    runs,
  );
});
