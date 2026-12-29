// The grades a report has: as of its last day, and only what the students have been given, in a class that holds grades. In a
// class with no terms, of the year so far.
import type { Grades } from '../layer/grades/grades.ts';
import { classGrades } from './classGrades.ts';
import { readTerms } from './classes.ts';
import type { ClassId } from './ids.ts';
import { holdsGrades } from './standing.ts';

/** The report's own term. Null in a class with none. */
export const termOf = (classId: ClassId, report: number) =>
  readTerms(classId).find(({ number }) => number === report) ?? null;

/** Null: the class isn't here. */
export const reportGrades = (classId: ClassId, report: number): Grades | null =>
  classGrades(classId, termOf(classId, report)?.ends || null, holdsGrades(classId) ? 'returned' : 'all');
