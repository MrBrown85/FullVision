/**
 * A save: blank cells marked Missing or Excused all at once, from a student's name, from a column and in Class Results, on
 * the new layer the live site runs on. Taking the marking back leaves a cell the teacher has changed since: the student who
 * handed it in late, or has a grade by now. The old computer app did the same (its Gradebook and Class Results tests, until
 * Dec 29, 2026).
 */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { openOnDoor, studentNamed, useDoor } from './helpers/class-on-door.js';

const CLASS = 'reef-class';
const WORK = ['lab', 'quiz', 'essay'];
const STUDENTS = ['ash', 'birch', 'cedar'];
const things = [
  ['competency', 'plan', { name: 'Plan' }],
  ...WORK.map(id => ['assessment', id, { title: id, assigned: '2026-10-05', competencies: ['plan'] }]),
  ...STUDENTS.flatMap(id => studentNamed(id, id, 'Reef')),
];
const level = (student, work, put = { level: 3, sign: 0 }) => ({
  student,
  work,
  part: 'level',
  competency: 'plan',
  put,
});
const status = (student, work, put) => ({ student, work, part: 'status', put });
/** Ash has the essay graded, and Birch's is Excused: neither is blank. */
const given = [level('ash', 'essay'), status('birch', 'essay', 'excused')];

let door, parts;
beforeAll(async () => {
  useDoor();
  door = {
    ...(await import('../data-api/blanks.ts')),
    ...(await import('../data-api/rowMarks.ts')),
    ...(await import('../data-api/undo.ts')),
    ...(await import('../data-api/marks.ts')),
  };
});
const openWith = async (marks, id = CLASS) => {
  parts = await openOnDoor({ id, fields: { name: 'Science 8', grade: '8' }, things, marks });
};
beforeEach(async () => {
  localStorage.clear();
  await openWith(given);
});

const give = (...edits) => parts.marks.give(CLASS, edits);
/** What each cell says: its status, else its level. */
const said = (students, work, classId = CLASS) =>
  Object.fromEntries(
    students.flatMap(studentId =>
      work.flatMap(assessmentId => {
        const { status: now, levels } = door.readMark({ classId, studentId, assessmentId });
        const word = now ?? Object.values(levels)[0]?.level;
        return word ? [[`${studentId} ${assessmentId}`, word]] : [];
      }),
    ),
  );

describe('from a student’s name', () => {
  const row = () => said(['ash'], WORK);
  beforeEach(() => {
    expect(door.markRowCells(CLASS, 'ash', WORK, ['blank'], 'missing')).toBe(2);
    expect(row()).toEqual({ 'ash lab': 'missing', 'ash quiz': 'missing', 'ash essay': 3 });
  });

  it.each([
    ['Excused by now', () => give(status('ash', 'lab', 'excused')), 'excused'],
    ['Late by now', () => give(status('ash', 'lab', 'late')), 'late'],
    ['graded by now', () => give(status('ash', 'lab', null), level('ash', 'lab', { level: 4, sign: 0 })), 4],
  ])('Undo Last Marking leaves the one %s', (_, change, stays) => {
    change();
    door.unmarkRowCells(CLASS, 'ash');
    expect(row()).toEqual({ 'ash lab': stays, 'ash essay': 3 });
    expect(door.hasMarkedRow(CLASS, 'ash')).toBe(false);
  });

  it('with nothing changed it takes off every one it set, and no other', () => {
    door.unmarkRowCells(CLASS, 'ash');
    expect(row()).toEqual({ 'ash essay': 3 });
  });

  it('after the page is opened again it still leaves the one changed', async () => {
    // What this device kept of the marking, read by a page that never made it: the same class under another name.
    const AGAIN = 'reef-again';
    const names = Array.from({ length: localStorage.length }, (_, at) => localStorage.key(at));
    for (const name of names)
      localStorage.setItem(name.replaceAll(CLASS, AGAIN), localStorage.getItem(name).replaceAll(CLASS, AGAIN));
    await openWith([...given, status('ash', 'lab', 'late'), status('ash', 'quiz', 'missing')], AGAIN);
    expect(door.hasMarkedRow(AGAIN, 'ash')).toBe(true);
    door.unmarkRowCells(AGAIN, 'ash');
    expect(said(['ash'], WORK, AGAIN)).toEqual({ 'ash lab': 'late', 'ash essay': 3 });
  });

  it('⌘Z leaves the one changed', () => {
    give(status('ash', 'lab', 'late'));
    door.undoLast(CLASS);
    expect(row()).toMatchObject({ 'ash lab': 'late', 'ash essay': 3 });
  });
});

describe('from a column, or in Class Results', () => {
  const column = work => said(STUDENTS, [work]);

  it('Undo leaves the student changed since, and takes off the rest', () => {
    expect(door.markBlankCells(CLASS, 'essay', STUDENTS, 'missing')).toBe(1);
    expect(door.markBlankCells(CLASS, 'lab', STUDENTS, 'missing')).toBe(3);
    give(status('birch', 'lab', 'late'));
    door.unmarkBlankCells(CLASS, 'lab');
    expect(column('lab')).toEqual({ 'birch lab': 'late' });
    expect(column('essay')).toEqual({ 'ash essay': 3, 'birch essay': 'excused', 'cedar essay': 'missing' });
  });

  it('⌘Z leaves the student changed since', () => {
    door.markBlankCells(CLASS, 'lab', STUDENTS, 'excused');
    give(status('birch', 'lab', null), level('birch', 'lab'));
    door.undoLast(CLASS);
    expect(column('lab')).toMatchObject({ 'birch lab': 3 });
  });

  it('only the students asked for are marked, sent and taken back', async () => {
    const before = (await parts.waiting(CLASS)).length;
    door.markBlankCells(CLASS, 'lab', ['ash', 'birch'], 'missing');
    const sent = (await parts.waiting(CLASS)).slice(before).flatMap(({ edits }) => edits);
    expect(sent).toEqual([status('ash', 'lab', 'missing'), status('birch', 'lab', 'missing')]);
    door.unmarkBlankCells(CLASS, 'lab');
    expect(column('lab')).toEqual({});
  });
});
