// The whole class list in one answer: the Mac waits for each thing it asks, so a question a student was a wait a student.
import type { Withdrawn } from '../../../data-api/enrolment.ts';
import type { StudentRow } from '../../../data-api/classStudents.ts';
import type { DesignationCell } from '../model/students.ts';
import { designationCell } from '../model/students.ts';
import { withdrawnOn } from '../model/withdrawn.ts';

export const designationCells = (rows: readonly StudentRow[]): readonly DesignationCell[] => rows.map(designationCell);

export const withdrawnDays = (students: readonly Withdrawn[]): readonly string[] => students.map(withdrawnOn);
