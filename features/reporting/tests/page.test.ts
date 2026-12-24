import { expect, it } from 'vitest';
import { toClassId, toStudentId } from '../../../data-api/ids.ts';
import type { StudentComment } from '../../../data-api/reportComments.ts';
import type { Student } from '../../../data-api/students.ts';
import type { Reads } from '../model/page.ts';
import { readWriteComments } from '../model/page.ts';

const CLASS = toClassId('c1');
const person = (id: string): Student => ({
  id: toStudentId(id),
  name: id,
  shortName: id,
  firstName: id,
  lastName: '',
  pronouns: 'she/her',
  number: '',
  flagged: false,
  initials: '',
  colour: '',
  designations: [],
});
const said = (id: string, report: number): StudentComment => ({
  studentId: toStudentId(id),
  isWritten: true,
  text: `${id} in ${report}`,
  isApproved: id === 'ana',
  approvedOn: '',
  mayHaveOldPronouns: false,
  earlier: [],
});
const LIST = ['ana', 'ben', 'cy'];

/** A class of three on Report 2, whose list is not in the comments' order. */
const door = (more: Partial<Reads> = {}): Reads => ({
  readClassState: () => 'here',
  readHasCourses: () => false,
  readReportRoster: () => LIST.map(person),
  readLastStudent: () => '',
  readReports: () => [1, 2].map(number => ({ number, name: `Report ${number}` })),
  readReportShown: () => 2,
  readComments: (_, report) => ['cy', 'ben', 'ana'].map(id => said(id, report)),
  readSupports: () => ['IEP'],
  ...more,
});
const page = (asked: string, more: Partial<Reads> = {}) => readWriteComments(CLASS, asked, door(more));

it('shows the student asked for with their own comment, and who is above and below (D12 D13)', () => {
  expect(page('ben').shown).toMatchObject({
    student: { id: 'ben' },
    comment: { text: 'ben in 2' },
    facts: ['she/her', 'IEP'],
    above: 'ana',
    below: 'cy',
  });
  expect(page('ana').shown?.above).toBeNull();
  expect(page('cy').shown?.below).toBeNull();
});

it('opens on the last student open, else the first', () => {
  expect(page('', { readLastStudent: () => 'cy' }).shown?.student.id).toBe('cy');
  expect(page('').shown?.student.id).toBe('ana');
  expect(page('', { readLastStudent: () => 'gone' }).shown?.student.id).toBe('ana');
});

it('never shows another student in place of one who can’t be found', () => {
  for (const state of ['here', 'offline'] as const) {
    const gone = page('gone', { readClassState: () => state, readLastStudent: () => 'ben' });
    expect(gone).toMatchObject({ shown: null, isSettled: false, isMissing: true });
    expect(gone.empty.title).toBe('Student Not Found');
  }
});

it('shows nobody else when the student on screen is taken out of the class', () => {
  const shown = { readLastStudent: () => 'ben' };
  expect(page('ben', shown).shown?.student.id).toBe('ben');
  const after = page('ben', { ...shown, readReportRoster: () => [person('ana'), person('cy')] });
  expect(after).toMatchObject({ shown: null, isMissing: true, isSettled: false });
});

it('puts nobody in place of the student asked for until the whole list is here', () => {
  for (const state of ['coming', 'unchecked', 'failed'] as const) {
    const waiting = page('new', { readClassState: () => state });
    expect(waiting).toMatchObject({ shown: null, isSettled: false });
    expect(waiting.isMissing).toBe(false);
    expect(waiting.empty.title).toBe(state === 'failed' ? 'This Class Didn’t Load' : 'Loading this class…');
    expect(page('ben', { readClassState: () => state }).shown?.student.id).toBe('ben');
  }
  expect(page('', { readClassState: () => 'coming' }).shown).toBeNull();
});

it('counts who is ready only in a class that is all here, or with no internet in this device’s copy', () => {
  const counted = (['coming', 'unchecked', 'failed', 'here', 'offline'] as const).map(
    state => page('ana', { readClassState: () => state }).ready?.words,
  );
  expect(counted).toEqual([undefined, undefined, undefined, '1 of 3 Ready', '1 of 3 Ready']);
});

it('says a class has no students only once that is known', () => {
  const nobody = { readReportRoster: () => [], readComments: () => [] };
  expect(page('ana', nobody)).toMatchObject({
    shown: null,
    ready: null,
    isMissing: false,
    empty: { title: 'No students' },
  });
  const failed = page('ana', { ...nobody, readClassState: () => 'failed' });
  expect(failed.empty.title).toBe('This Class Didn’t Load');
});
