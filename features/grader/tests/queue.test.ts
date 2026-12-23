import { expect, it } from 'vitest';
import type { Student } from '../../../data-api/students.ts';
import { toStudentId } from '../../../data-api/ids.ts';
import { openUnit, stepsFrom } from '../model/queue.ts';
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
