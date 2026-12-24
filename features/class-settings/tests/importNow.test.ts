// What the Mac's review is given: the teacher's changes, replayed on the file, are the web's own answers.
import { expect, it, vi } from 'vitest';
import { toClassId, toStudentId } from '../../../data-api/ids.ts';
import type { ImportAsked } from '../model/importNow.ts';
import { importSaved, readImport } from '../model/importNow.ts';

const { rows, saved } = vi.hoisted(() => ({ rows: vi.fn(), saved: vi.fn() }));
vi.mock('../../../data-api/classStudents.ts', () => ({ readStudentRows: rows }));
vi.mock('../../../data-api/enrolment.ts', () => ({ readWithdrawn: () => [] }));
vi.mock('../../../data-api/classDetails.ts', () => ({ readClassDetails: () => ({ name: 'Science 8' }) }));
vi.mock('../../../data-api/importRoster.ts', () => ({ saveImport: saved }));

const ask = (text: string, more: Partial<ImportAsked> = {}): ImportAsked => ({
  classId: toClassId('sci'),
  text,
  readings: [],
  fixes: [],
  ticks: [],
  answers: [],
  isChecking: false,
  ...more,
});
const kit = {
  id: toStudentId('kit'),
  key: 'kit',
  fullName: 'Kit Marsh',
  firstName: 'Kit',
  lastName: 'Marsh',
  number: '12',
  preferred: '',
  pronouns: '',
  born: '',
  designations: [],
  ell: false,
};

it('goes straight to what it adds when every column is known, and saves only what is ticked (G1 G5 G19 G22)', () => {
  rows.mockReturnValue([]);
  const file = 'First Name,Last Name,Homeroom\nPriya,Kaur,B\nLeo,Martin,B\n';
  expect(readImport(ask(file))).toMatchObject({
    isFirst: true,
    isChecking: false,
    title: 'Ready to Add 2 Students',
    foot: { button: 'Add 2 Students', mayGo: true },
  });
  saved.mockReturnValue([toStudentId('priya')]);
  const done = importSaved(ask(file, { ticks: [{ key: 'added-3', isOn: false }] }));
  expect(saved.mock.lastCall?.[1]).toMatchObject({ added: [{ firstName: 'Priya' }], withdrawn: [] });
  expect(done).toMatchObject({ title: '1 Student Added to Science 8', addedIds: ['priya'], blankIds: [] });
});

it('reads a column another way, takes the last thing typed, and lets a box be emptied (G6 G12 G13 G20)', () => {
  rows.mockReturnValue([]);
  const file = 'Who,Student Number\nPriya,70\n,71\n';
  expect(readImport(ask(file)).foot.mayGo).toBe(false);
  const readings = [{ column: 0, holds: 'firstName', dates: null }];
  const fix = (text: string) => ({ line: 3, what: 'name' as const, text });
  const names = (more: Partial<ImportAsked>) =>
    readImport(ask(file, { readings, ...more })).added.map(({ name }) => name);
  expect(names({})).toEqual(['Priya']);
  expect(names({ fixes: [fix('Leo'), fix('Martin, Leo')] })).toEqual(['Priya', 'Leo Martin']);
  expect(names({ fixes: [fix('Leo'), fix('')] })).toEqual(['Priya']);
});

it('withdraws nobody by itself, and does nothing with a doubtful name until it is answered (G15 G18)', () => {
  rows.mockReturnValue([kit]);
  const file = 'Student Number,Name\n99,Kit Marsh\n';
  const now = readImport(ask(file));
  expect(now.asked).toMatchObject([{ line: 2, name: 'Kit Marsh', answer: null }]);
  expect([now.added, now.missing, now.foot.mayGo]).toEqual([[], [], false]);
  const answered = readImport(ask(file, { answers: [{ line: 2, answer: 'new' }] }));
  expect(answered.added).toHaveLength(1);
  expect(answered.missing).toMatchObject([{ name: 'Kit Marsh', isOn: false }]);
});
