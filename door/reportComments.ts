// The comments saved for a class's reports, to read. A comment belongs to a class, a student and a report's number.
import { fieldsOf, listOf, textOf } from '../data-api/check.ts';
import { plainText, withDeadline } from '../data-api/commentShown.ts';
import { mayHaveOldPronouns } from '../data-api/pronouns.ts';
import { dayOf } from '../data-api/lastOpened.ts';
import { designationInfo } from '../shared/constants.ts';
import { reportingTermReportNames } from '../shared/reporting-term-presets.ts';
import { kept, noteChoice, onChange } from './changes.ts';
import { readToday } from './classObservations.ts';
import type { ClassState } from './classes.ts';
import { readClassState, readTerms } from './classes.ts';
import type { ClassId, StudentId } from './ids.ts';
import { openClassId } from './open.ts';
import { layer } from './parts.ts';
import { storedTerms } from './storedTerms.ts';
import { readStudents } from './students.ts';

export { keepLastStudent, keepLastTab, readLastStudent, readLastTab } from '../data-api/lastOpened.ts';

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
  const names: unknown = reportingTermReportNames(storedTerms(classId));
  const reports = readTerms(classId).map(({ number, name }, i) => {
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

/** Null goes back to now's. */
export function showReport(classId: ClassId, report: number | null): void {
  picked = report === null ? null : { classId, report };
  noteChoice();
}

/** `today`: a deadline passes at midnight, with nothing saved. */
const readKept = kept((classId: ClassId, report: string, state: ClassState, _today: string) => {
  const maySayNone = state === 'here' || state === 'offline';
  return readStudents(classId, 'lastName').map(({ id, pronouns }): StudentComment => {
    const all = layer().reports.of(classId, id);
    const own = layer().reports.read(classId, { student: id, report: Number(report) });
    const words = plainText(own.words);
    const [isWritten, isApproved] = [words.trim() !== '', own.approvedAt !== null];
    const isKnown = isWritten || maySayNone;
    const text = isApproved ? words : withDeadline(classId, words, own.deadline ?? '');
    const set = fieldsOf(fieldsOf(own.record)['pronouns']);
    const keptWords = ['subj', 'obj', 'poss', 'refl'].map(key => textOf(set[key]));
    // As they were saved, a passed deadline too.
    const earlier = all
      .filter(each => each.report < Number(report))
      .map(each => ({ report: each.report, text: plainText(each.words), isApproved: each.approvedAt !== null }))
      .filter(each => each.text.trim())
      .reverse();
    return {
      studentId: id,
      isWritten: isKnown ? isWritten : null,
      text: isKnown ? text : null,
      isApproved: isKnown ? isApproved : null,
      approvedOn: isKnown && isApproved ? dayOf(own.approvedAt) : '',
      mayHaveOldPronouns: !isApproved && mayHaveOldPronouns(text, pronouns, keptWords),
      earlier: earlier.length || maySayNone ? earlier : null,
    };
  });
});

/** One for each student in the class, by last name. */
export const readComments = (classId: ClassId, report: number): readonly StudentComment[] =>
  readKept(classId, String(report), readClassState(classId), readToday(classId));

type Support = 'ELL' | 'IEP';

/** What a student's report may go by in place of a letter grade: a class with no letters has none. */
export const readSupports = kept((classId: ClassId, studentId: StudentId): readonly Support[] => {
  const { students, things } = layer();
  if (things.read(classId, 'class', classId)?.gradingStyle === 'proficiency') return [];
  const codes = students.list(classId).find(({ id }) => id === studentId)?.designations ?? [];
  const hasPlan = codes.some(code => designationInfo(code)?.iep);
  return [...(codes.includes('ELL') ? (['ELL'] as const) : []), ...(hasPlan ? (['IEP'] as const) : [])];
});
