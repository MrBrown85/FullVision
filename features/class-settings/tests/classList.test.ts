import { expect, it } from 'vitest';
import { readClassList } from '../model/classList.ts';

it('explains a spreadsheet and an empty file (F9, F10)', () => {
  expect(readClassList('list.xlsx', '', null)).toMatchObject({ kind: 'spreadsheet', title: 'This Is an Excel File' });
  expect(readClassList('list.csv', 'PK\u0003\u0004', null).kind).toBe('spreadsheet');
  for (const text of ['', '\n,,\n', 'First Name,Last Name'])
    expect(readClassList('list.csv', text, null)).toMatchObject({ kind: 'empty', title: 'This File Is Empty' });
});

it('names the columns when none holds names, and reads the one that is chosen', () => {
  const text = 'Pupil #,Homeroom,Status\n1234567,Marsh,in';
  expect(readClassList('list.csv', text, null)).toMatchObject({
    kind: 'no names',
    after: '. Its columns are Pupil #, Homeroom and Status.',
  });
  expect(readClassList('list.csv', text, 1)).toMatchObject({ kind: 'read', title: '1 Row Read' });
});

it('counts the rows, and says what is left out and shows no address (F13, F14)', () => {
  const card = readClassList('list.csv', 'Name,Grade,Email\nKit Marsh,8,k@home.example\n,8,r@home.example', null);
  expect(card).toMatchObject({ title: '2 Rows Read', after: ', with 1 student. Nothing is saved yet.' });
  expect(card.hint).toContain('Left out: Grade. FullVision doesn’t keep them. To check');
  expect(JSON.stringify(card)).not.toContain('@');
});

it('doesn’t say that FullVision leaves out what may be designations (F14)', () => {
  const { hint } = readClassList('list.csv', 'Name,Codes,Block\nKit Marsh,Q,A\nRowan Lee,P,A', null);
  expect(hint).toContain('Left out: Block. FullVision doesn’t keep them.');
});
