// The student list beside every page: its order, what shows beside each name, and whether it is open. Each choice is the
// teacher's own, kept with their account.
import { kept } from './changes.ts';
import { fieldsOf, numberOf, oneOf, textOf } from './check.ts';
import type { ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { courseGradeMode, studentRosterBadges } from '../shared/calc.ts';
import { PROF_CODES } from '../shared/constants.ts';
import { getViewPref, saveViewPref } from '../shared/data-term-ratings.ts';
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

export const readRosterOrder = kept(
  (classId: ClassId): RosterOrder => oneOf(getViewPref('gb-roster-sort-' + classId), ORDERS) ?? 'lastName',
);

export const setRosterOrder = (classId: ClassId, order: RosterOrder): void =>
  saveViewPref('gb-roster-sort-' + classId, order);

/** The choices this class has: one graded by proficiency alone has no percentage. */
export const readRosterShows = kept((classId: ClassId): readonly RosterShow[] =>
  courseGradeMode(classId) === 'proficiency' ? ['grade', 'none'] : SHOWS,
);

export const readRosterShow = kept((classId: ClassId): RosterShow => {
  const choices = readRosterShows(classId);
  const saved = oneOf(getViewPref('gb-roster-show-' + classId), choices);
  return saved ?? (choices.includes('both') ? 'both' : 'grade');
});

export const setRosterShow = (classId: ClassId, show: RosterShow): void =>
  saveViewPref('gb-roster-show-' + classId, show);

/** The class's students, in the teacher's order. */
export const readRoster = (classId: ClassId): readonly Student[] => readStudents(classId, readRosterOrder(classId));

/** Of the grades in use: `readRosterBadges` is the one to ask for. */
export function badgesOf(classId: ClassId, studentId: StudentId): readonly RosterBadge[] {
  const show = readRosterShow(classId);
  if (show === 'none') return [];
  const { prof, letter } = fieldsOf(studentRosterBadges(classId, studentId));
  const badges: RosterBadge[] = [];
  if (prof && show !== 'percent') {
    const { text, level, title } = fieldsOf(prof);
    const words = text === PROF_CODES[0] ? 'Insufficient Evidence' : textOf(title);
    badges.push({ text: textOf(text), level: numberOf(level) ?? 0, title: words });
  }
  if (letter) {
    const { text, level, title, grade, pct } = fieldsOf(letter);
    const words = { both: text, percent: pct, grade: grade || pct }[show];
    badges.push({ text: textOf(words), level: numberOf(level) ?? 0, title: textOf(title) });
  }
  return badges;
}

export const readRosterBadges = kept((classId: ClassId, studentId: StudentId): readonly RosterBadge[] =>
  badgesOf(classId, studentId),
);

/** A student in the list, with what shows beside their name. */
export interface RosterRow {
  readonly student: Student;
  readonly badges: readonly RosterBadge[];
}

/** The whole list in one read, for the Mac, where every read crosses into the engine and back. */
export const readRosterRows = (classId: ClassId): readonly RosterRow[] =>
  readRoster(classId).map(student => ({ student, badges: readRosterBadges(classId, student.id) }));

export const readRosterOpen = (): boolean => getViewPref('gb-sidebar-vis') !== 'false';

export const setRosterOpen = (open: boolean): void => saveViewPref('gb-sidebar-vis', open);
