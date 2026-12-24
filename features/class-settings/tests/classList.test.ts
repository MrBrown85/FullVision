import { expect, it } from 'vitest';
import { readClassList } from '../model/classList.ts';

it('explains an Excel or Numbers file and an empty one (F9, F10)', () => {
  expect(readClassList('list.xlsx', '', null)).toMatchObject({ kind: 'spreadsheet', title: 'This Is an Excel File' });
  expect(readClassList('list.csv', 'PK\u0003\u0004', null).kind).toBe('spreadsheet');
  // A Numbers file, by its name, and by what is in it under another name.
  expect(readClassList('list.numbers', 'Name', null).kind).toBe('spreadsheet');
  expect(readClassList('renamed.csv', 'PK\u0003\u0004Index/Document.iwa', null).kind).toBe('spreadsheet');
  for (const text of ['', '\n,,\n', 'First Name,Last Name'])
    expect(readClassList('list.csv', text, null)).toMatchObject({ kind: 'empty', title: 'This File Is Empty' });
});

it('names the columns when none holds names, and reads the one that is chosen', () => {
  const text = 'Pupil #,Homeroom,Status\n1234567,Marsh,in';
  expect(readClassList('list.csv', text, null)).toMatchObject({
    kind: 'no names',
    after: '. Its columns are Pupil #, Homeroom and Status.',
  });
  expect(readClassList('list.csv', text, 1)).toMatchObject({ kind: 'read', title: '1 Student Found' });
});

it('counts the students, and says what is left out and shows no address (F13, F14)', () => {
  const card = readClassList('list.csv', 'Name,Grade,Email\nKit Marsh,8,k@home.example\n,8,r@home.example', null);
  expect(card).toMatchObject({
    title: '1 Student Found',
    after: '. Nothing is saved yet. 1 row had no first or last name, so it was left out.',
  });
  expect(card.hint).toContain('Left out: Grade. FullVision doesn’t keep them. To add the students');
  expect(JSON.stringify(card)).not.toContain('@');
});

it('doesn’t say that FullVision leaves out what may be designations (F14)', () => {
  const { hint } = readClassList('list.csv', 'Name,Codes,Block\nKit Marsh,Q,A\nRowan Lee,P,A', null);
  expect(hint).toContain('Left out: Block. FullVision doesn’t keep them.');
});

it('says how many rows with no name it left out, and nothing when there are none', () => {
  const two = readClassList('list.csv', 'Name,DOB\nKit Marsh,\n,2012-05-15\n,2012-05-16', null);
  expect(two.after).toBe('. Nothing is saved yet. 2 rows had no first or last name, so they were left out.');
  const none = readClassList('list.csv', 'Name\nKit Marsh\nRowan Lee', null);
  expect(none).toMatchObject({ title: '2 Students Found', after: '. Nothing is saved yet.' });
});

it('finds no names in a name column that is blank in every row, until another column is chosen', () => {
  const text = 'First Name,Last Name,Student Number,Reach\n,,123,Marsh';
  expect(readClassList('list.csv', text, null)).toMatchObject({
    kind: 'no names',
    title: 'No Names Found',
    before: 'FullVision found no student names in ',
    after: '. Its columns are First Name, Last Name, Student Number and Reach.',
    hint: 'If one of them holds the names, choose it. If this is the wrong file, choose another.',
  });
  expect(readClassList('list.csv', ',,they/them,1234567', null)).toMatchObject({
    kind: 'no names',
    after: '.',
    hint: 'If this is the wrong file, choose another.',
  });
  expect(readClassList('list.csv', text, 3)).toMatchObject({ kind: 'read', title: '1 Student Found' });
});
