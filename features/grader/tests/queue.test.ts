import { expect, it } from 'vitest';
import type { Student } from '../../../data-api/students.ts';
import { toStudentId } from '../../../data-api/ids.ts';
import type { GradeUnit } from '../../../data-api/groups.ts';
import { countFrom, endsOn, openOn, openUnit, stepsFrom, worksOwner } from '../model/queue.ts';
import { ana, ben, cy, group, madeDoor, madePlace, single } from './made.ts';

/** Who ‹ and › open. */
const around = (...given: Parameters<typeof stepsFrom>) => stepsFrom(...given).map(({ studentId }) => studentId);
const from = (student: Student, order: readonly Student[] = [], byGroup = false) =>
  madePlace({ studentId: student.id, order: order.map(({ id }) => id), byGroup });

it('goes through the students the page gave it, in that order, and through the class by last name with none (A9)', () => {
  const door = madeDoor();
  expect(around(from(ben), door)).toEqual([ana.id, cy.id]);
  expect(around(from(ben, [cy, ben]), door)).toEqual([cy.id, null]);
  expect(around(from(ana, [cy, ben]), door)).toEqual([null, null]);
});

it('passes over a student who has left the class (A17)', () => {
  const place = { ...from(ben), order: [toStudentId('gone'), ana.id, ben.id] };
  expect(around(place, madeDoor())).toEqual([ana.id, null]);
});

it('opens the group for a member still with it, and only the student for one graded separately (P1)', () => {
  const door = madeDoor({ readGradeUnits: () => [group('Group 1', ana, ben), single(cy)] });
  expect(openUnit(from(ben), door)).toMatchObject({ studentId: ana.id, group: 'Group 1' });
  expect(openUnit(from(cy), door)).toMatchObject({ studentId: cy.id, group: '' });
});

it('from Assignments goes group by group, and from other pages keeps to their students, in their order (C15, C16)', () => {
  const units = [group('Group 1', cy, ana), single(ben)];
  const door = madeDoor({ readGradeUnits: () => units });
  expect(around(from(ben, [ana, ben, cy], true), door)).toEqual([cy.id, null]);
  expect(around(from(ben, [ben, ana, cy]), door)).toEqual([null, cy.id]);
  expect(around(from(ben, [ben]), door)).toEqual([null, null]);
});

it('says Previous and Next Student, or only Previous and Next on a group (B3)', () => {
  const door = madeDoor({ readGradeUnits: () => [group('Group 1', ana, ben), single(cy)] });
  const labels = (student: Student) => stepsFrom(from(student), door).map(({ label }) => label);
  expect(labels(cy)).toEqual(['Previous Student', 'Next Student']);
  expect(labels(ana)).toEqual(['Previous', 'Next']);
});

it('counts who the page is on among those ‹ and › go through, in their order, a group once', () => {
  const door = madeDoor();
  const pair = madeDoor({ readGradeUnits: () => [group('Group 1', ana, ben), single(cy)] });
  expect(countFrom(from(ben), door)).toBe('2 of 3');
  expect(countFrom(from(ben, [cy, ana, ben]), door)).toBe('3 of 3');
  expect(countFrom(from(cy), pair)).toBe('2 of 2');
  expect(countFrom(from(ben, [ben]), door)).toBe('');
});

/** The page opened on Ben, in a pair with Ana, then read again with these grades in the class. */
function openedThen(units: readonly GradeUnit[] | null, order: readonly Student[] = []) {
  const before = madeDoor({ readGradeUnits: () => [group('Pair 1', ana, ben), single(cy)] });
  const place = openOn(from(ben, order), ben.id, before);
  const door = madeDoor({ readGradeUnits: () => units });
  const unit = openUnit(place, door);
  return { unit, place, door, ends: unit && endsOn(place, unit) };
}

it('stays on the group when the one it was opened on leaves it, and goes back to one still in it (P1, A16)', () => {
  const { unit, place, door, ends } = openedThen([group('Pair 1', ana), single(ben), single(cy)], [ben, cy, ana]);
  expect(unit).toMatchObject({ studentId: ana.id, group: 'Pair 1' });
  expect(ends).toBe(ana.id);
  // › goes on from where it was opened, so nobody between is passed over.
  expect(around(place, door)).toEqual([null, ben.id]);
  expect(openUnit(openOn(place, ben.id, door), door)).toEqual(single(ben));
});

it('takes the member back who left, as an undo does, and a new number for the group (P1)', () => {
  expect(openedThen([group('Pair 1', ana, ben), single(cy)])).toMatchObject({
    unit: { members: [ana.id, ben.id] },
    ends: ben.id,
  });
  expect(openedThen([group('Pair 2', ben, ana)]).unit?.group).toBe('Pair 2');
});

it('closes when its group is gone, everyone has left it, or it has someone new, and goes on to nobody (P1, A17)', () => {
  expect(openedThen(null).unit).toBe(null);
  expect(openedThen([single(ana), single(ben), single(cy)]).unit).toBe(null);
  expect(openedThen([group('Pair 1', ben, cy), single(ana)]).unit).toBe(null);
  const own = openOn(from(cy), cy.id, madeDoor());
  expect(openUnit(own, madeDoor({ readGradeUnits: () => [group('Pair 1', cy, ana)] }))).toBe(null);
});

it('has the work of whoever a group was opened on, until a step, and through an undo', () => {
  const together = group('Group 1', ana, ben);
  const door = madeDoor({ readGradeUnits: () => [together, single(cy)] });
  const place = openOn(from(ben), ben.id, door);
  expect(worksOwner(place, together)).toBe(ben.id);
  // An undo names the member the grade is read from.
  expect(worksOwner(openOn(place, ana.id, door), together)).toBe(ben.id);
  const next = openOn(place, cy.id, door);
  expect(worksOwner(next, single(cy))).toBe(cy.id);
  const [back] = stepsFrom(next, door);
  expect(worksOwner(openOn(next, back.studentId ?? cy.id, door), together)).toBe(ana.id);
  // Ben is graded separately from another device: the group stays, with a member's work.
  expect(worksOwner(place, group('Group 1', ana, cy))).toBe(ana.id);
});
