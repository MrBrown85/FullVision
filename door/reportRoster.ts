// The student list beside Reporting: its order and the grades beside the names are as of the report's last day, from returned
// work only, as on the report itself. Beside every other page they are the year so far (roster.ts).
import { kept } from './changes.ts';
import { readToday } from './classObservations.ts';
import { readTermShown } from './classes.ts';
import type { ClassId, StudentId } from './ids.ts';
import { reportGrades, termOf } from './reportGrades.ts';
import type { RosterBadge, RosterOrder } from './roster.ts';
import { badgesOf, readRosterOrder } from './roster.ts';
import type { Student } from './students.ts';
import { studentsInOrder } from './students.ts';

const readOrdered = kept((classId: ClassId, report: string, order: RosterOrder, _today: string) =>
  studentsInOrder(classId, order, reportGrades(classId, Number(report))),
);
export const readReportRoster = (classId: ClassId, report: number): readonly Student[] =>
  readOrdered(classId, String(report), readRosterOrder(classId), readToday(classId));

const readBadges = kept((classId: ClassId, studentId: StudentId, report: string, _today: string) =>
  badgesOf(classId, studentId, reportGrades(classId, Number(report))),
);
/** `today`: IE turns to F at midnight with nothing saved. */
export const readReportBadges = (classId: ClassId, studentId: StudentId, report: number): readonly RosterBadge[] =>
  readBadges(classId, studentId, String(report), readToday(classId));

/** What the list's grades go up to: the report and its last day. Null in a class with no terms, whose grades have none. */
export const readReportEnd = (classId: ClassId, report: number) => {
  const term = termOf(classId, report);
  return term?.ends ? term : null;
};

const readFirst = kept((classId: ClassId, report: string, _today: string): boolean => {
  const grades = reportGrades(classId, Number(report));
  // The same class seen up to the term the Gradebook shows, null for the year so far. Only the days are asked for, no mark.
  const until = termOf(classId, readTermShown(classId) ?? 0)?.ends || null;
  return Boolean(grades?.isOver) && !grades?.as({ until }).isOver;
});
/** Whether the course is over on this report and not yet in the Gradebook: under 50% is F on the one and IE in the other. */
export const readEndsFirst = (classId: ClassId, report: number): boolean =>
  readFirst(classId, String(report), readToday(classId));
