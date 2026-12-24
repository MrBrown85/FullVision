import { expect, it } from 'vitest';
import type { Student } from '../../../data-api/students.ts';
import type { ReturnLists } from '../../../data-api/returns.ts';
import type { WhoShown } from '../model/queue.ts';
import { countShown, showOf, stepsShown } from '../model/show.ts';
import { ana, ben, cy, group, madeDoor, madePlace, single } from './made.ts';

const ids = (students: readonly Student[]) => students.map(({ id }) => id);
const lists = (toReturn: readonly Student[], returned: readonly Student[] = []): ReturnLists => ({
  toReturn: ids(toReturn),
  returned: ids(returned),
  toGrade: [],
  notIn: [],
  takesWork: false,
});
const doorWith = (found: ReturnLists | null, more: Parameters<typeof madeDoor>[0] = {}) =>
  madeDoor({ readReturnLists: () => found, ...more });
const on = (student: Student, show: WhoShown, order: readonly Student[] = []) =>
  madePlace({ studentId: student.id, show, order: ids(order) });

it('counts each choice among the page’s own students, and greys one with nobody (C1)', () => {
  const show = showOf(on(ben, 'all', [cy, ben]), doorWith(lists([ana, cy])));
  expect(show?.choices.map(({ label, count, isOn, isOff }) => [label, count, isOn, isOff])).toEqual([
    ['To Return', 1, false, false],
    ['Returned', 0, false, true],
    ['All', 2, true, false],
  ]);
  expect(show?.spoken).toBe('Show: All, 2');
});

it('is not there with one student, or where nothing is returned or handed in (C3)', () => {
  expect(showOf(on(ben, 'all', [ben]), doorWith(lists([ben])))).toBe(null);
  expect(showOf(on(ben, 'all'), doorWith(null))).toBe(null);
});

it('opens the first student of a choice that leaves out the one on the page (C5)', () => {
  const opens = (student: Student) =>
    showOf(on(student, 'all', [cy, ben, ana]), doorWith(lists([ana, cy])))?.choices[0]?.opens;
  expect(opens(ben)).toBe(cy.id);
  expect(opens(ana)).toBe(ana.id);
});

it('takes ‹ and › over whoever it leaves out, and goes back to All when it runs out (C6)', () => {
  const around = (...given: Parameters<typeof stepsShown>) => stepsShown(...given).map(({ studentId }) => studentId);
  expect(around(on(ana, 'toReturn'), doorWith(lists([ana, cy])))).toEqual([null, cy.id]);
  // Returned a moment ago: the page is still on Ben.
  expect(around(on(ben, 'toReturn'), doorWith(lists([ana, cy], [ben])))).toEqual([ana.id, cy.id]);
  const ranOut = doorWith(lists([], [ana, ben]));
  expect(showOf(on(ben, 'toReturn'), ranOut)?.on).toBe('all');
  expect(around(on(ben, 'toReturn'), ranOut)).toEqual([ana.id, cy.id]);
});

it('counts only whoever Show is on, and the student on the page until it goes on from them', () => {
  const count = (student: Student, found: ReturnLists) => countShown(on(student, 'toReturn'), doorWith(found));
  expect(count(cy, lists([ana, cy]))).toBe('2 of 2');
  expect(count(ben, lists([ana, cy], [ben]))).toBe('2 of 3');
  expect(count(ben, lists([], [ana, ben]))).toBe('2 of 3');
});

it('lists a group for any member’s draft, one the page isn’t showing too, and as Returned only with none left', () => {
  const door = (found: ReturnLists) =>
    doorWith(found, { readGradeUnits: () => [group('Group 1', ana, ben), single(cy)] });
  const next = (show: WhoShown, found: ReturnLists) => stepsShown(on(cy, show, [ana, cy]), door(found))[0].studentId;
  expect(next('toReturn', lists([ben, cy]))).toBe(ana.id);
  expect(next('returned', lists([ben], [ana, cy]))).toBe(null);
  expect(next('returned', lists([], [ana, ben, cy]))).toBe(ana.id);
});

it('has Return N Graded while grades wait, naming them (Q17)', () => {
  const who = '2 drafts: Ana and Cy can’t see them yet.';
  const door = doorWith(lists([ana, cy]), { readToReturn: () => ({ students: ids([ana, cy]), who, leftOut: '' }) });
  expect(showOf(on(ben, 'all'), door)?.returnAll).toEqual({ label: 'Return 2 Graded', tip: who });
  expect(showOf(on(ben, 'all'), doorWith(lists([])))?.returnAll).toBe(null);
});

it('has To Grade and Not In while the piece takes work, counts a group once, and names who waits (C2, C4, C7)', () => {
  const found = { ...lists([]), toGrade: ids([ana, ben]), notIn: ids([cy]), takesWork: true };
  const show = showOf(
    on(ben, 'all'),
    doorWith(found, { readGradeUnits: () => [group('Group 1', ana, ben), single(cy)] }),
  );
  expect(show?.choices.map(({ label, count }) => `${label} ${count}`)).toEqual([
    'To Grade 1',
    'To Return 0',
    'Returned 0',
    'Not In 1',
    'All 3',
  ]);
  expect(show?.waiting).toEqual({
    title: 'Groups to Grade',
    names: [{ studentId: ana.id, name: 'Group 1', isOpen: true }],
  });
  expect(stepsShown(on(cy, 'toGrade'), doorWith(found)).map(({ studentId }) => studentId)).toEqual([ben.id, null]);
});
