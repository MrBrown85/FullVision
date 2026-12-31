// The student list beside every page: its order, what shows beside each name, and whether it is open. Each choice is the
// teacher's own, kept with their account.
import type { Grades } from '../layer/grades/grades.ts';
import { rosterParts } from '../layer/grades/overall.ts';
import { orNull } from '../layer/reads.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import type { Student } from './students.ts';
import { readStudents } from './students.ts';

const ORDERS = ['firstName', 'lastName', 'gradeLow', 'missing', 'flagged'] as const;

export type RosterOrder = (typeof ORDERS)[number];

const SHOWS = ['grade', 'percent', 'both', 'none'] as const;

/** What shows beside a name. */
export type RosterShow = (typeof SHOWS)[number];

/** A grade beside a name: "PRF", "B 78%". `level` from 0 to 4 gives its colour. */
export interface RosterBadge {
  readonly text: string;
  readonly level: number;
  /** The code in words, for a tooltip. */
  readonly title: string;
}

/** A student in the list, with what shows beside their name. */
export interface RosterRow {
  readonly student: Student;
  readonly badges: readonly RosterBadge[];
}

const orderIn = orNull('firstName', 'lastName', 'gradeLow', 'missing', 'flagged');

const showIn = orNull('grade', 'percent', 'both', 'none');

const [ORDER, SHOW, OPEN] = ['gb-roster-sort-', 'gb-roster-show-', 'gb-sidebar-vis'];

export const readRosterOrder = kept(
  (classId: ClassId): RosterOrder => orderIn(layer().own?.choice(ORDER + classId)) ?? 'lastName',
);

export const setRosterOrder = (classId: ClassId, order: RosterOrder): void =>
  void layer().own?.choose(ORDER + classId, order);

/** The choices this class has: one graded by proficiency alone has no percentage. */
export const readRosterShows = kept((classId: ClassId): readonly RosterShow[] => {
  const style = layer().things.read(classId, 'class', classId)?.gradingStyle;
  return !style || style === 'proficiency' ? ['grade', 'none'] : ['grade', 'percent', 'both', 'none'];
});

export const readRosterShow = kept((classId: ClassId): RosterShow => {
  const choices = readRosterShows(classId);
  const saved = showIn(layer().own?.choice(SHOW + classId));
  return saved && choices.includes(saved) ? saved : choices.includes('both') ? 'both' : 'grade';
});

export const setRosterShow = (classId: ClassId, show: RosterShow): void =>
  void layer().own?.choose(SHOW + classId, show);

/** The class's students, in the teacher's order. */
export const readRoster = (classId: ClassId): readonly Student[] => readStudents(classId, readRosterOrder(classId));

export function badgesOf(
  classId: ClassId,
  studentId: StudentId,
  grades: Grades | null = classGrades(classId),
): readonly RosterBadge[] {
  const show = readRosterShow(classId);
  if (show === 'none' || !grades) return [];
  const { level, letter, name } = rosterParts(grades, studentId);
  const course = grades.course(studentId);
  const percent = `${course.percent}%`;
  const words = { both: letter?.text ?? '', percent, grade: course.letter || percent }[show];
  return [
    ...(level && show !== 'percent' ? [{ ...level, title: level.level ? name : 'Insufficient Evidence' }] : []),
    ...(letter ? [{ text: words, level: letter.level, title: '' }] : []),
  ];
}

export const readRosterBadges = kept((classId: ClassId, studentId: StudentId): readonly RosterBadge[] =>
  badgesOf(classId, studentId),
);

/** The whole list in one read, for the Mac, where every read crosses into the engine and back. */
export const readRosterRows = (classId: ClassId): readonly RosterRow[] =>
  readRoster(classId).map(student => ({ student, badges: readRosterBadges(classId, student.id) }));

export const readRosterOpen = (): boolean => layer().own?.choice(OPEN) !== false;

export const setRosterOpen = (open: boolean): void => void layer().own?.choose(OPEN, open);
