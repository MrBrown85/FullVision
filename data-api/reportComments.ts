// The comments saved for a class's reports, to read. A comment belongs to a class, a student and a report's number, and
// only this file knows how it is kept: nothing else says whose words these are, or whether the teacher has approved them.
import { kept, noteChoice, onChange } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import { mayHaveOldPronouns } from './pronouns.ts';
import { readToday } from './classObservations.ts';
import type { ClassState } from './classes.ts';
import { readClassState, readTerms } from './classes.ts';
import { plainText, withDeadline } from './commentShown.ts';
import type { ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { courseGradeMode } from '../shared/calc.ts';
import { designationInfo } from '../shared/constants.ts';
import { getReportingTerms } from '../shared/data-courses-terms.ts';
import { getStudents } from '../shared/data-roster.ts';
import { getTermRatings, getViewPref } from '../shared/data-term-ratings.ts';
import { reportingTermReportNames } from '../shared/reporting-term-presets.ts';
import { openClassId } from './open.ts';
import { readStudents } from './students.ts';

/** Report N goes home at the end of the class's term N. */
export interface Report {
  readonly number: number;
  /** The school's own name for it, else the term's. */
  readonly name: string;
}

/** One in a report before this one. */
interface EarlierComment {
  readonly report: number;
  readonly text: string;
  readonly isApproved: boolean;
}

/** Null is not known: the class has not loaded, and this device's copy has nothing of it. Never that there is none. */
export interface StudentComment {
  readonly studentId: StudentId;
  /** Whether there is a comment. One can be written and have no text to show: its one sentence held a passed deadline. */
  readonly isWritten: boolean | null;
  /** Plain text, as today's page shows it. Draw it as text, never as HTML. */
  readonly text: string | null;
  /** Not approved is a draft: no family may read it. */
  readonly isApproved: boolean | null;
  /** "Dec 9", '' when it isn't approved. */
  readonly approvedOn: string;
  /** A draft that may say "he" of a student who is now "they". Today's page would write it again with the new ones. */
  readonly mayHaveOldPronouns: boolean;
  /** The student's comments in the reports before this one, the newest first. */
  readonly earlier: readonly EarlierComment[] | null;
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
// Another class opened: this one opens on now's report again.
onChange(() => {
  if (picked && picked.classId !== openClassId()) picked = null;
});

/** The report Write Comments is on: the one picked since the class opened, else now's. */
export function readReportShown(classId: ClassId): number {
  const report = picked?.classId === classId ? picked.report : null;
  return readReports(classId).find(({ number }) => number === report)?.number ?? reportNow(classId);
}

/** Null goes back to now's. The page must ask for that as it opens or closes: each visit starts on now's. No other
    page's grades follow it. */
export function showReport(classId: ClassId, report: number | null): void {
  picked = report === null ? null : { classId, report };
  noteChoice();
}

/** "Dec 9" */
export function dayOf(moment: unknown): string {
  const at = new Date(textOf(moment));
  return Number.isNaN(at.getTime()) ? '' : at.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** One report's comment as it was saved, but for its HTML. */
function readRow(saved: unknown) {
  const row = fieldsOf(saved);
  return { row, words: plainText(textOf(row['narrative'])), isApproved: Boolean(row['approvedAt']) };
}

/** `today`: a deadline passes at midnight, with nothing saved. */
const readKept = kept((classId: ClassId, report: string, state: ClassState, _today: string) => {
  const all = fieldsOf(getTermRatings(classId));
  const maySayNone = state === 'here' || state === 'offline';
  return readStudents(classId, 'lastName').map(({ id, pronouns }): StudentComment => {
    const own = fieldsOf(all[id]);
    const { row, words, isApproved } = readRow(own[`term-${report}`]);
    const isWritten = words.trim() !== '';
    const text = isApproved ? words : withDeadline(classId, words, textOf(row['ieDeadline']));
    const set = fieldsOf(fieldsOf(row['draftMeta'])['pronouns']);
    const keptWords = ['subj', 'obj', 'poss', 'refl'].map(key => textOf(set[key]));
    const isKnown = isWritten || maySayNone;
    const earlier = readEarlier(own, Number(report));
    return {
      studentId: id,
      isWritten: isKnown ? isWritten : null,
      text: isKnown ? text : null,
      isApproved: isKnown ? isApproved : null,
      approvedOn: isKnown && isApproved ? dayOf(row['approvedAt']) : '',
      mayHaveOldPronouns: !isApproved && mayHaveOldPronouns(text, pronouns, keptWords),
      earlier: earlier.length || maySayNone ? earlier : null,
    };
  });
});

/** As they were saved, a passed deadline too: today's page changes nothing in these. */
const readEarlier = (own: Readonly<Record<string, unknown>>, report: number): readonly EarlierComment[] =>
  Object.keys(own)
    .map(term => {
      const { words, isApproved } = readRow(own[term]);
      return { report: numberOf(/^term-(\d+)$/.exec(term)?.[1]) ?? Infinity, text: words, isApproved };
    })
    .filter(comment => comment.report < report && comment.text.trim())
    .sort((a, b) => b.report - a.report);

/** One for each student in the class, by last name, however many courses the class is. */
export const readComments = (classId: ClassId, report: number): readonly StudentComment[] =>
  readKept(classId, String(report), readClassState(classId), readToday(classId));

type Support = 'ELL' | 'IEP';

/** What a student's report may go by in place of a letter grade: a class with no letters has none. */
export const readSupports = kept((classId: ClassId, studentId: StudentId): readonly Support[] => {
  if (courseGradeMode(classId) === 'proficiency') return [];
  const student = listOf(getStudents(classId)).find(row => fieldsOf(row)['id'] === studentId);
  const codes = listOf(fieldsOf(student)['designations']).map(textOf);
  const hasPlan = codes.some(code => fieldsOf(designationInfo(code))['iep']);
  return [...(codes.includes('ELL') ? (['ELL'] as const) : []), ...(hasPlan ? (['IEP'] as const) : [])];
});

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
