// What is sent for whom: the one thing this page must never get wrong.
import { beforeEach, expect, it, vi } from 'vitest';
import { picked } from '../model/choices.ts';
import type { Pile } from '../model/pile.ts';
import { fileFor, fileKept, fileRead, fileReadFor, NO_FILES, paperPressed } from '../model/pile.ts';
import { NOT_RUN } from '../model/run.ts';
import { noticed } from '../model/where.ts';
import { isStopped, writesOf } from '../model/writes.ts';
import { toAssessmentId } from '../../../data-api/ids.ts';
import { inNow } from './adding.ts';
import { ash, CLASS, file, LAB, maple, match, PLACES, river, work } from './made.ts';

vi.mock('../../../data-api/addWork.ts', async () => (await import('./adding.ts')).door());
vi.mock('../../../data-api/sendWork.ts', () => ({ readUpload: vi.fn() }));
beforeEach(() => inNow.clear());

const given = (...to: readonly (typeof maple)[]): Pile =>
  noticed(
    PLACES,
    to.reduce((pile, studentId, at) => fileReadFor(pile, file(`f${at}`), studentId), NO_FILES),
  );
const writes = (pile: Pile) => writesOf(PLACES, { pile, run: NOT_RUN }, 'all');

it('sends each student their own files, in the list’s order, as new work or more pages (R2 C5)', () => {
  inNow.set(maple, work());
  const { students, question } = writes(given(maple, river, maple));
  expect(
    students.map(({ cell, how, seen, fileIds }) => [cell.studentId, cell.assessmentId, how, seen, fileIds]),
  ).toEqual([
    [river, LAB, 'new', '', ['f1']],
    [maple, LAB, 'add', 'first', ['f0', 'f2']],
  ]);
  expect(question).toBeNull();
});

it('takes the place of work turned down before, but not while another student has a part of it', () => {
  const kept = (pile: Pile, id: string, to: typeof maple, upload: string) => fileKept(pile, file(id), to, upload);
  const whole = kept(kept(given(river), 'a', maple, 'u1'), 'b', maple, 'u2');
  const parted = kept(kept(whole, 'c', ash, 'u3'), 'd', maple, 'u3');
  const of = (pile: Pile) => writes(noticed(PLACES, pile)).students.map(each => [each.cell.studentId, each.kept]);
  expect(of(whole)).toEqual([
    [river, []],
    [maple, ['u1', 'u2']],
  ]);
  expect(of(parted)).toEqual([
    [river, []],
    [ash, []],
    [maple, ['u1', 'u2']],
  ]);
});

it('sends nothing for a student skipped, or whose work changed since the files were placed (B11 D5 D7)', () => {
  inNow.set(maple, work());
  const pile = given(maple, ash);
  inNow.set(ash, work({ seen: 'came meanwhile' }));
  expect(writes(picked(pile, { studentId: maple, forId: null }, work(), 'skip')).students).toEqual([]);
});

it('asks before it replaces a student’s own photos, and names the work it is to replace', () => {
  inNow.set(maple, work());
  const { students, question } = writes(picked(given(maple), { studentId: maple, forId: null }, work(), 'replace'));
  expect(students).toMatchObject([{ how: 'replace', seen: 'first' }]);
  expect(question?.title).toBe('Replace Maple’s Photos?');
});

it('sets to paper only those with nothing in and no files (C13 C14)', () => {
  const set = [maple, ash].reduce(paperPressed, given());
  inNow.set(ash, work());
  expect(writes(set).onPaper).toEqual([{ ...PLACES[0], studentIds: [maple] }]);
  expect(writes(fileReadFor(set, file('a'), maple)).onPaper).toEqual([]);
});

it('stops a full class, and everything when the computer is full (R5)', () => {
  const [first, second] = writes(given(maple, ash)).students;
  if (!first || !second) throw new Error('Two are ready.');
  const elsewhere = { ...second, cell: { ...second.cell, classId: second.cell.classId } };
  expect(isStopped('class_full', first, elsewhere)).toBe(true);
  expect(isStopped('not_saved', first, second)).toBe(false);
  expect(isStopped('storage_full', first, second)).toBe(true);
});

it('sends a late paper to the assessment it is for, apart from the student’s other files (Q2)', () => {
  const essay = toAssessmentId('essay');
  const pile = fileFor(given(maple, maple), 'f1', { classId: CLASS, assessmentId: essay });
  const { students } = writes(pile);
  expect(students.map(({ cell, how, fileIds }) => [cell.studentId, cell.assessmentId, how, fileIds])).toEqual([
    [maple, LAB, 'new', ['f0']],
    [maple, essay, 'new', ['f1']],
  ]);
});

it('adds the others’ work while a file waits, and sends none of the waiting one (F15)', () => {
  const { students } = writes(fileRead(given(maple), file('waits'), match()));
  expect(students.map(({ fileIds }) => fileIds)).toEqual([['f0']]);
});
