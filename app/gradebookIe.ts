// Whose course grade the Gradebook shows as IE now, under 50% with the course not over: for the term it shows, and with grades
// not returned yet. Print Reports says why its F differs. Only who comes from here and never a grade, as a report's own files
// read none that isn't returned.
import { kept } from '../data-api/changes.ts';
import type { ClassId, StudentId } from '../data-api/ids.ts';
import { readOverall } from '../data-api/overall.ts';
import { readStudents } from '../data-api/students.ts';

/** An IE the teacher chose for a report has no percent. It isn't one of these. */
const WORKED_OUT = /^IE \d/;

export const readGradebookIe = kept(
  (classId: ClassId): ReadonlySet<StudentId> =>
    new Set(
      readStudents(classId, 'lastName')
        .map(({ id }) => id)
        .filter(id => readOverall(classId, id).grades.some(({ text }) => WORKED_OUT.test(text))),
    ),
);
