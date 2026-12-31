// What Reporting was last open on, and a comment's day.
import type { ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { textOf } from './check.ts';
import { getViewPref } from '../shared/data-term-ratings.ts';

/** "Dec 9" */
export function dayOf(moment: unknown): string {
  const at = new Date(textOf(moment));
  return Number.isNaN(at.getTime()) ? '' : at.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** Kept while FullVision is open. Not saved: the data layer's own save makes room on a full device by dropping a class's
    copy, which is no price to pay for this. */
const lastIn = new Map<ClassId, StudentId>();

/** The student whose comment was last open in this class, here or, on this device, in today's page. '' for none. */
export const readLastStudent = (classId: ClassId): string =>
  lastIn.get(classId) ?? textOf(getViewPref(`gb-tq-student-${classId}`));

export function keepLastStudent(classId: ClassId, studentId: StudentId): void {
  lastIn.set(classId, studentId);
}

/** Reporting's two tabs, by the names today's FullVision has for them in the address. */
type ReportingTab = 'questionnaire' | 'progress';

/** Kept while FullVision is open, as the last student is. One for every class: a class picked on Print Reports opens
    there. */
let lastTab: ReportingTab = 'questionnaire';

/** The tab Reporting was last on. An address that names none opens it. */
export const readLastTab = (): ReportingTab => lastTab;

export function keepLastTab(tab: ReportingTab): void {
  lastTab = tab;
}
