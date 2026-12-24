import { expect, it } from 'vitest';
import { toStudentId } from '../../../data-api/ids.ts';
import type { StudentComment } from '../../../data-api/reportComments.ts';
import { cardOf, noteOf, readyOf } from '../model/comments.ts';

const REPORTS = [
  { number: 1, name: 'Nov Report Card' },
  { number: 3, name: 'Term 3 (no report published)' },
];
const made = (own: Partial<StudentComment> = {}): StudentComment => ({
  studentId: toStudentId('ana'),
  isWritten: true,
  text: 'Ana works well.',
  isApproved: false,
  approvedOn: '',
  mayHaveOldPronouns: false,
  earlier: [],
  ...own,
});
const approved = { isApproved: true, approvedOn: 'Dec 9' };

it('says No Comment, else Needs Approval, else nothing, and marks an approved one (D2 D9)', () => {
  expect(noteOf(made())).toEqual({ words: 'Needs Approval', isReady: false, hasChanged: false });
  expect(noteOf(made(approved))).toEqual({ words: '', isReady: true, hasChanged: false });
  expect(noteOf(made({ isWritten: false, text: '' }))).toEqual({
    words: 'No Comment',
    isReady: false,
    hasChanged: false,
  });
});

it('never says No Comment of one that may not have loaded', () => {
  const unknown = made({ isWritten: null, text: null, isApproved: null, earlier: null });
  expect(noteOf(unknown)).toEqual({ words: '', isReady: false, hasChanged: false });
  expect(cardOf(unknown, REPORTS, '')).toMatchObject({ tabs: [], approved: '' });
});

it('counts the approved ones, and says so when that is all of them (C2 C3)', () => {
  expect(readyOf([made(approved), made(), made()])).toEqual({ ready: 1, all: 3, isAll: false, words: '1 of 3 Ready' });
  expect(readyOf([made(approved), made(approved)])).toMatchObject({ isAll: true, words: 'All 2 Ready' });
});

it('has a tab for each earlier report with a comment, read only (K26)', () => {
  const comment = made({
    ...approved,
    earlier: [2, 1].map(report => ({ report, text: `Said in ${report}`, isApproved: false })),
  });
  const own = cardOf(comment, REPORTS, '');
  // Report 2 has been taken out of the class since.
  expect(own.tabs.map(({ name }) => name)).toEqual(['This Report', 'Report 2', 'Nov Report Card']);
  expect(own).toMatchObject({ approved: 'Approved Dec 9', earlier: '', paragraphs: [] });
  const first = cardOf(comment, REPORTS, '1');
  expect(first).toMatchObject({ earlier: 'Nov Report Card · read only', paragraphs: ['Said in 1'] });
  expect(first).toMatchObject({ approved: '', chosen: '1' });
  expect(cardOf(comment, REPORTS, '5')).toEqual(own);
  expect(cardOf(made(), REPORTS, '').tabs).toEqual([]);
});

it('says the reason to look first, and marks an approved one with a sentence out of date (D2 D9)', () => {
  expect(noteOf(made(), 'Same as Ben').words).toBe('Same as Ben');
  expect(noteOf(made(approved), 'Sentence Out of Date')).toMatchObject({ isReady: true, hasChanged: true });
  expect(noteOf(made(), 'Sentence Out of Date').hasChanged).toBe(false);
});
