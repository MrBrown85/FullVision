// The reports as the class's saved setup has them. Every change to the setup is saved at once, so what is read here is
// what prints.
import { kept } from '../../../data-api/changes.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { readReports } from '../../../data-api/reportComments.ts';
import type { SavedSetup } from '../../../data-api/reportSetup.ts';
import { readClassSetup } from '../../../data-api/reportSetup.ts';
import { readToday } from '../../../data-api/classObservations.ts';
import { openSetup } from './oldSetup.ts';
import type { StudentReportRead } from './report.ts';
import { readStudentReport } from './report.ts';

export const readSetup = kept((classId: ClassId): SavedSetup => openSetup(readClassSetup(classId)));

// By day too: "As of" says it, and work falls due at midnight.
const readKept = kept((classId: ClassId, studentId: StudentId, report: string, _today: string): StudentReportRead => {
  const number = Number(report);
  const name = readReports(classId).find(each => each.number === number)?.name ?? '';
  return readStudentReport(classId, studentId, number, name, readSetup(classId));
});

/** The same object for as long as the report says the same thing. */
export const readShownReport = (classId: ClassId, studentId: StudentId, report: number): StudentReportRead =>
  readKept(classId, studentId, String(report), readToday(classId));
