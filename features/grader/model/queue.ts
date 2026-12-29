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
  /** The grade the page is on, which openOn fills. Null in what a page first asks for. */
  readonly opened: GradeUnit | null;
  /** What Show is on. Left out, it is All. */
  readonly show?: WhoShown;
  /** The Inbox's stacks, to go through one after another. This assessment is one of them. */
  readonly run?: GradingRun | null;
  /** The first try's work shows, while a second is in. It goes back to the new one with another student. */
  readonly isFirst: boolean;
}

/** Whose grades ‹ and › go through: everyone's, or those whose work waits to be graded, to be returned, is returned, or
    isn't in. */
export type WhoShown = 'toGrade' | 'toReturn' | 'returned' | 'notIn' | 'all';

interface RunPiece {
  readonly assessmentId: AssessmentId;
  readonly studentIds: readonly StudentId[];
}

/** Every piece opens on the Show the run began with. */
export interface GradingRun {
  readonly pieces: readonly RunPiece[];
  readonly show: WhoShown;
}

/** One of ‹ and ›. */
export interface GraderStep {
  readonly label: string;
  /** Who it opens. Null at the first or the last. */
  readonly studentId: StudentId | null;
  /** In a run, the piece it goes on to, or back to. Null for the same one. */
  readonly piece: AssessmentId | null;
  /** The last of a run's: it ends in All Caught Up. */
  readonly isFinish: boolean;
}

const alone = (studentId: StudentId): GradeUnit => ({ studentId, group: '', members: [studentId] });

/** Whether this is still the grade that was opened: the same student, or a group with nobody new in it. */
const isStill = (opened: GradeUnit, { group, members }: GradeUnit): boolean =>
  Boolean(group) === Boolean(opened.group) && members.every(id => opened.members.includes(id));

/** The grade the page is on. A member still with their group opens the group, and the page stays on it when a member
    leaves. Null once that grade is gone: going on to another would mark someone unseen. */
export function openUnit({ classId, assessmentId, studentId, opened }: GraderPlace, door: QueueReads = DOOR) {
  const units = door.readGradeUnits(classId, assessmentId) ?? [alone(studentId)];
  return units.find(unit => (opened ? isStill(opened, unit) : unit.members.includes(studentId))) ?? null;
}

/** The place for this student, on opening and after every step or undo: from here the page keeps to the grade it is now.
    An undo on the grade already open leaves whose work shows as it is. */
export function openOn(place: GraderPlace, studentId: StudentId, door: QueueReads = DOOR): GraderPlace {
  const from = { ...place, studentId, opened: null, isFirst: false };
  const opened = openUnit(from, door);
  const isSame = place.opened !== null && opened !== null && isStill(place.opened, opened);
  return { ...from, studentId: isSame ? place.studentId : studentId, opened };
}

/** The place on their group's grade, for a student opened alone who turns out to be in one: students join on their own
    pages, and the news can come after the Grader has opened. Null for anyone else. */
export function joinedGroup(place: GraderPlace, door: QueueReads = DOOR): GraderPlace | null {
  if (place.opened?.group !== '') return null;
  const now = openOn(place, place.studentId, door);
  return now.opened?.group ? now : null;
}

/** Whose work is beside the grade: in a group, the member the page was opened on. ‹ and › pick nobody, and open the one
    the grade is read from. */
export const worksOwner = ({ studentId }: GraderPlace, unit: GradeUnit): StudentId =>
  unit.members.includes(studentId) ? studentId : unit.studentId;

/** Whose cell the page behind goes back to: who it opened on, or once they have left the group, another it shows. */
export const endsOn = ({ studentId, order }: GraderPlace, { studentId: shown, members }: GradeUnit): StudentId =>
  [studentId, ...order].find(id => members.includes(id) && (!order.length || order.includes(id))) ?? shown;

/** The students the page gave, those still in the class. */
export function studentsOf({ classId, order }: GraderPlace, door: QueueReads = DOOR): readonly StudentId[] {
  const everyone = door.readStudents(classId, 'lastName').map(({ id }) => id);
  return order.length ? order.filter(id => everyone.includes(id)) : everyone;
}

/** The grades to go through, in order. */
export function unitsInOrder(place: GraderPlace, door: QueueReads = DOOR): readonly GradeUnit[] {
  const { classId, assessmentId, order, byGroup, opened } = place;
  const students = studentsOf(place, door);
  const units = door.readGradeUnits(classId, assessmentId) ?? students.map(alone);
  // The grade on the page keeps its place when a member leaves.
  const placeOf = (unit: GradeUnit) => {
    const members = opened && isStill(opened, unit) ? opened.members : unit.members;
    return students.findIndex(id => members.includes(id));
  };
  const listed = units.filter(unit => placeOf(unit) >= 0);
  return byGroup || !order.length ? listed : [...listed].sort((a, b) => placeOf(a) - placeOf(b));
}

/** Whether ‹ and › stop at a grade. */
export type IsListed = (unit: GradeUnit) => boolean;
const everyone: IsListed = () => true;

/** "3 of 27": where the grade on the page is among those ‹ and › go through. One Show has just let go of still counts
    while it is open, so a Return doesn't move the numbers. '' for the only one. */
export function countFrom(place: GraderPlace, door: QueueReads = DOOR, isListed = everyone): string {
  const open = openUnit(place, door)?.studentId;
  const counted = unitsInOrder(place, door).filter(unit => unit.studentId === open || isListed(unit));
  const at = counted.findIndex(({ studentId }) => studentId === open);
  return at >= 0 && counted.length > 1 ? `${at + 1} of ${counted.length}` : '';
}

/** ‹ and ›. Each passes over the grades that aren't `isListed`. */
export function stepsFrom(
  place: GraderPlace,
  door: QueueReads = DOOR,
  isListed = everyone,
): readonly [GraderStep, GraderStep] {
  const units = unitsInOrder(place, door);
  const open = openUnit(place, door);
  const at = units.findIndex(({ studentId }) => studentId === open?.studentId);
  const before = units.slice(0, Math.max(at, 0)).filter(isListed).at(-1);
  const after = at < 0 ? undefined : units.slice(at + 1).find(isListed);
  const step = (label: string, to: GradeUnit | undefined) => ({
    label,
    studentId: to?.studentId ?? null,
    piece: null,
    isFinish: false,
  });
  return [
    step(open?.group ? LABELS.previous : LABELS.previousStudent, before),
    step(open?.group ? LABELS.next : LABELS.nextStudent, after),
  ];
}
