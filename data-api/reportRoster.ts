// The student list beside Reporting: its order and the grades beside the names are as of the report's last day, from returned
// work only, as on the report itself. Beside every other page they are the year so far (roster.ts).
import { kept } from './changes.ts';
import { readClassState, readTerms } from './classes.ts';
import { readToday } from './classObservations.ts';
import { asOfReport } from './commentFacts.ts';
import type { ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { courseHasEnded, readAsOfTerm } from '../shared/calc.ts';
import { ReportScores } from '../shared/report-scores.ts';
import type { RosterBadge, RosterOrder } from './roster.ts';
import { badgesOf, readRosterOrder } from './roster.ts';
import type { Student } from './students.ts';
import { studentsInOrder } from './students.ts';

/** Whether it is known which grades are returned. Until then no grade is drawn, nor put in order. */
const isKnown = (classId: ClassId): boolean => readClassState(classId) !== 'coming' && ReportScores.ready(classId);

const readOrdered = kept((classId: ClassId, report: string, order: RosterOrder, _today: string) =>
  isKnown(classId)
    ? asOfReport(classId, Number(report), () => studentsInOrder(classId, order))
    : studentsInOrder(classId, order === 'gradeLow' ? 'lastName' : order),
);
export const readReportRoster = (classId: ClassId, report: number): readonly Student[] =>
  readOrdered(classId, String(report), readRosterOrder(classId), readToday(classId));

const readBadges = kept(
  (classId: ClassId, studentId: StudentId, report: string, _today: string): readonly RosterBadge[] =>
    isKnown(classId) ? asOfReport(classId, Number(report), () => badgesOf(classId, studentId)) : [],
);
/** `today`: IE turns to F at midnight with nothing saved. */
export const readReportBadges = (classId: ClassId, studentId: StudentId, report: number): readonly RosterBadge[] =>
  readBadges(classId, studentId, String(report), readToday(classId));

/** What the list's grades go up to: the report and its last day. Null in a class with no terms, whose grades have none. */
export const readReportEnd = (classId: ClassId, report: number) => {
  const term = readTerms(classId).find(({ number, ends }) => number === report && ends);
  return term ?? null;
};

const readFirst = kept(
  (classId: ClassId, report: string, _today: string): boolean =>
    readAsOfTerm(classId, report, () => courseHasEnded(classId)) && !courseHasEnded(classId),
);
/** Whether the course is over on this report and not yet in the Gradebook: under 50% is F on the one and IE in the other. */
export const readEndsFirst = (classId: ClassId, report: number): boolean =>
  readFirst(classId, String(report), readToday(classId));
