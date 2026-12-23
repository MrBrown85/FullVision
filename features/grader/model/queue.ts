// Whose grade is open, and who comes before and after: the students the page gave, a group taken once.
import { readGradeUnits } from '../../../data-api/groups.ts';
import type { GradeUnit } from '../../../data-api/groups.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { readStudents } from '../../../data-api/students.ts';
import { LABELS } from './labels.ts';

const DOOR = { readGradeUnits, readStudents };
export type QueueReads = typeof DOOR;

/** Where the teacher is, and where they came from. */
export interface GraderPlace {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  readonly studentId: StudentId;
  /** The students that page shows, in its order. Empty for the class by last name. */
  readonly order: readonly StudentId[];
  /** Assignments goes group by group. Every other page keeps groups to its own order. */
  readonly byGroup: boolean;
}

/** One of ‹ and ›. */
export interface GraderStep {
  readonly label: string;
  /** Who it opens. Null at the first or the last. */
  readonly studentId: StudentId | null;
}

const alone = (studentId: StudentId): GradeUnit => ({ studentId, group: '', members: [studentId] });

/** The grade that is open: a member still with their group opens the group. */
export function openUnit({ classId, assessmentId, studentId }: GraderPlace, door: QueueReads = DOOR): GradeUnit {
  const units = door.readGradeUnits(classId, assessmentId) ?? [];
  return units.find(({ members }) => members.includes(studentId)) ?? alone(studentId);
}

function unitsInOrder({ classId, assessmentId, order, byGroup }: GraderPlace, door: QueueReads): readonly GradeUnit[] {
  const everyone = door.readStudents(classId, 'lastName').map(({ id }) => id);
  const students = order.length ? order.filter(id => everyone.includes(id)) : everyone;
  const units = door.readGradeUnits(classId, assessmentId) ?? students.map(alone);
  const placeOf = ({ members }: GradeUnit) => students.findIndex(id => members.includes(id));
  const listed = units.filter(unit => placeOf(unit) >= 0);
  return byGroup || !order.length ? listed : [...listed].sort((a, b) => placeOf(a) - placeOf(b));
}

export function stepsFrom(place: GraderPlace, door: QueueReads = DOOR): readonly [GraderStep, GraderStep] {
  const units = unitsInOrder(place, door);
  const open = openUnit(place, door);
  const at = units.findIndex(({ studentId }) => studentId === open.studentId);
  const step = (label: string, to: number) => ({ label, studentId: (at < 0 ? null : units[to]?.studentId) ?? null });
  return [
    step(open.group ? LABELS.previous : LABELS.previousStudent, at - 1),
    step(open.group ? LABELS.next : LABELS.nextStudent, at + 1),
  ];
}
