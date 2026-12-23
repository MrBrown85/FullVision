// The comments saved for a class's reports, to read. A comment belongs to a class, a student and a report's number, and
// only this file knows how it is kept: nothing else says whose words these are, or whether the teacher has approved them.
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { NotesState } from './classObservations.ts';
import { readObservationsState, readToday } from './classObservations.ts';
import { readTerms } from './classes.ts';
import type { ClassId, StudentId } from './ids.ts';
import {
  _safeLSSet,
  courseGradeMode,
  designationInfo,
  getReportingTerms,
  getStudents,
  getSubjects,
  getTermRatings,
  getViewPref,
  reportingTermReportNames,
} from './layer.ts';
import { readStudents } from './students.ts';

/** Report N goes home at the end of the class's term N. */
export interface Report {
  readonly number: number;
  /** The school's own name for it, else the term's. */
  readonly name: string;
}

interface EarlierComment {
  readonly report: number;
  readonly text: string;
}

export interface StudentComment {
  readonly studentId: StudentId;
  /** As plain text. '' when none was written; null when nobody can say, as the class has not loaded. */
  readonly text: string | null;
  /** Not approved is a draft: no family may read it. */
  readonly isApproved: boolean;
  /** "Dec 9", '' when it isn't approved. */
  readonly approvedOn: string;
  /** The student's comments in the reports before this one, the newest first. */
  readonly earlier: readonly EarlierComment[];
}

const SIX = [1, 2, 3, 4, 5, 6].map(number => ({ number, name: `Report ${number}` }));

/** A class with no terms has six. */
export const readReports = kept((classId: ClassId): readonly Report[] => {
  const terms = readTerms(classId);
  const names: unknown = reportingTermReportNames(getReportingTerms(classId));
  const reports = terms.map(({ number, name }, i) => {
    const own = name || `Report ${number}`;
    return { number, name: names ? textOf(listOf(names)[i]) || `${own} (no report published)` : own };
  });
  return reports.length ? reports : SIX;
});

/** The one whose term holds today, else the last that has started, else the first. */
function reportNow(classId: ClassId): number {
  const today = readToday(classId);
  const started = readTerms(classId).filter(({ starts }) => starts <= today);
  return (started.find(({ ends }) => today <= ends) ?? started.at(-1) ?? readReports(classId)[0] ?? { number: 1 })
    .number;
}

let picked: { readonly classId: ClassId; readonly report: number } | null = null;

/** The report Write Comments is on: the one picked on this visit, else now's. */
export function readReportShown(classId: ClassId): number {
  const report = picked?.classId === classId ? picked.report : null;
  return readReports(classId).find(({ number }) => number === report)?.number ?? reportNow(classId);
}

/** Null goes back to now's. No other page's grades follow it. */
export function showReport(classId: ClassId, report: number | null): void {
  picked = report === null ? null : { classId, report };
  noteChoice();
}

/** Comments were saved as HTML once. A new line for each block, no tags. */
function plainText(saved: string): string {
  if (!/<\/?(p|div|br|ul|ol|li|b|i|u|strong|em|span)\b[^>]*>/i.test(saved)) return saved;
  return saved
    .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6])\s*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCharCode(Number.parseInt(code, 16)))
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function dayOf(moment: unknown): string {
  const at = new Date(textOf(moment));
  return Number.isNaN(at.getTime()) ? '' : at.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

const readKept = kept((classId: ClassId, report: string, state: NotesState): readonly StudentComment[] => {
  const all = fieldsOf(getTermRatings(classId));
  return readStudents(classId, 'lastName').map(({ id }) => {
    const own = fieldsOf(all[id]);
    const textIn = (term: string) => plainText(textOf(fieldsOf(own[term])['narrative']));
    const { approvedAt } = fieldsOf(own[`term-${report}`]);
    const text = textIn(`term-${report}`);
    return {
      studentId: id,
      text: text.trim() || state === 'here' ? text : null,
      isApproved: Boolean(approvedAt),
      approvedOn: approvedAt ? dayOf(approvedAt) : '',
      earlier: Object.keys(own)
        .map(term => ({ report: numberOf(/^term-(\d+)$/.exec(term)?.[1]) ?? Infinity, text: textIn(term) }))
        .filter(comment => comment.report < Number(report) && comment.text.trim())
        .sort((a, b) => b.report - a.report),
    };
  });
});

/** One for each student in the class, by last name. */
export const readComments = (classId: ClassId, report: number): readonly StudentComment[] =>
  readKept(classId, String(report), readObservationsState(classId));

/** Two or more courses taught as one class. How each is reported waits on the owner
 * (docs/plans/per-course-reporting-plan.md), and until then Reporting opens in today's FullVision. */
export const readHasCourses = (classId: ClassId): boolean => listOf(getSubjects(classId)).length > 1;

/** What a student's report may go by in place of a letter grade: a class with no letters has none. */
export const readSupports = kept((classId: ClassId, studentId: StudentId): readonly ('ELL' | 'IEP')[] => {
  if (courseGradeMode(classId) === 'proficiency') return [];
  const student = listOf(getStudents(classId)).find(row => fieldsOf(row)['id'] === studentId);
  const codes = listOf(fieldsOf(student)['designations']).map(textOf);
  const hasPlan = codes.some(code => fieldsOf(designationInfo(code))['iep']);
  return [...(codes.includes('ELL') ? (['ELL'] as const) : []), ...(hasPlan ? (['IEP'] as const) : [])];
});

const lastKey = (classId: ClassId) => `gb-tq-student-${classId}`;

/** The student whose comment was last open in this class on this device, '' for none. Signing out forgets it. */
export const readLastStudent = (classId: ClassId): string => textOf(getViewPref(lastKey(classId)));

export function keepLastStudent(classId: ClassId, studentId: StudentId): void {
  _safeLSSet(lastKey(classId), studentId);
}
