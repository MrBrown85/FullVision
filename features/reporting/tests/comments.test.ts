import { expect, it } from 'vitest';
import { toStudentId } from '../../../data-api/ids.ts';
import type { StudentComment } from '../../../data-api/reportComments.ts';
import { beside, cardOf, noteOf, readyOf } from '../model/comments.ts';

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
  expect(noteOf(made())).toEqual({ words: 'Needs Approval', isReady: false });
  expect(noteOf(made(approved))).toEqual({ words: '', isReady: true });
  expect(noteOf(made({ isWritten: false, text: '' }))).toEqual({ words: 'No Comment', isReady: false });
});

it('never says No Comment of one that may not have loaded', () => {
  const unknown = made({ isWritten: null, text: null, isApproved: null, earlier: null });
  expect(noteOf(unknown)).toEqual({ words: '', isReady: false });
  expect(cardOf(unknown, REPORTS, '')).toMatchObject({ without: 'not known', tabs: [], approved: '', copies: '' });
  expect(cardOf(made({ isWritten: false, text: '' }), REPORTS, '').without).toBe('none');
});

it('counts the approved ones, and says so when that is all of them (C2 C3)', () => {
  expect(readyOf([made(approved), made(), made()])).toEqual({ ready: 1, all: 3, isAll: false, words: '1 of 3 Ready' });
  expect(readyOf([made(approved), made(approved)])).toMatchObject({ isAll: true, words: 'All 2 Ready' });
});

it('has a tab for each earlier report with a comment, read only and not to be copied (K26)', () => {
  const comment = made({
    ...approved,
    earlier: [2, 1].map(report => ({ report, text: `Said in ${report}`, isApproved: false })),
  });
  const own = cardOf(comment, REPORTS, '');
  // Report 2 has been taken out of the class since.
  expect(own.tabs.map(({ name }) => name)).toEqual(['This Report', 'Report 2', 'Nov Report Card']);
  expect(own).toMatchObject({ approved: 'Approved Dec 9', earlier: '', copies: 'Ana works well.' });
  const first = cardOf(comment, REPORTS, '1');
  expect(first).toMatchObject({ earlier: 'Nov Report Card · read only', paragraphs: ['Said in 1'] });
  expect(first).toMatchObject({ approved: '', copies: '', chosen: '1' });
  expect(cardOf(comment, REPORTS, '5')).toEqual(own);
  expect(cardOf(made(), REPORTS, '').tabs).toEqual([]);
});

it('counts characters, and keeps its paragraphs (K23)', () => {
  expect(cardOf(made({ text: 'x'.repeat(1032) }), REPORTS, '').count).toBe('1,032 characters');
  expect(cardOf(made({ text: 'x' }), REPORTS, '').count).toBe('1 character');
  expect(cardOf(made({ text: 'One.\n\n \nTwo.\nThree.' }), REPORTS, '').paragraphs).toEqual(['One.', 'Two.\nThree.']);
});

it('moves up and down the list, and on past the last to Print Reports (D12 D13)', () => {
  const students = ['a', 'b'].map(id => ({ id }));
  expect(beside(students, 'a', 1)).toEqual({ id: 'b' });
  expect(beside(students, 'b', -1)).toEqual({ id: 'a' });
  expect(beside(students, 'b', 1)).toBe('print');
  expect(beside(students, 'a', -1)).toBeNull();
});

it('shows a draft with old pronouns, and offers no copy of it (F19)', () => {
  const old = made({ mayHaveOldPronouns: true, earlier: [{ report: 1, text: 'Before.', isApproved: true }] });
  expect(cardOf(old, REPORTS, '')).toMatchObject({
    mayHaveOldPronouns: true,
    copies: '',
    paragraphs: ['Ana works well.'],
  });
  expect(cardOf(old, REPORTS, '1').mayHaveOldPronouns).toBe(false);
});
