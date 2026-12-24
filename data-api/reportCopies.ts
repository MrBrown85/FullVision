// The copies kept of the reports that were printed: each student's pages as they went home, on the account and on this
// device. Today's app reads and makes the same ones.
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { ReportIssues } from '../shared/report-copies.ts';

export type CopyPaper = 'letter' | 'legal';

export interface CopyListed {
  readonly id: string;
  /** "Printed Oct 20, 3:40 p.m." */
  readonly name: string;
}

export interface PrintedPages {
  readonly studentId: StudentId;
  /** '' for a copy that came from the account, which keeps no names. */
  readonly name: string;
  readonly sheets: number;
  readonly html: string;
}

export interface Copy extends CopyListed {
  /** The styles it was printed in. '' for one made here, which has its own with it. */
  readonly looks: string;
  readonly paper: CopyPaper;
  readonly students: readonly PrintedPages[];
}

const termOf = (report: number): string => `term-${report}`;

/** What was printed of this report, the newest first. */
export const readCopies = kept((classId: ClassId, report: string): readonly CopyListed[] =>
  ReportIssues.list(classId, termOf(Number(report))).map(entry => ({
    id: entry.id,
    name: ReportIssues.label(entry),
  })),
);

/** Asks the account for the copies made on other computers. */
export async function loadCopies(classId: ClassId): Promise<void> {
  if (await ReportIssues.sync(classId)) noteChoice();
}

/** What a student's pages come to. The day in "As of" is left out, so another day alone is no change. */
export const markOfPages = (html: string): string => ReportIssues.hash(html);

/** Each student's, in the last copy they were printed in. */
export const readPrinted = kept((classId: ClassId, report: string): Readonly<Record<StudentId, string | undefined>> =>
  ReportIssues.printedHashes(classId, termOf(Number(report))),
);

export interface ToKeep {
  readonly classId: ClassId;
  readonly report: number;
  readonly reportName: string;
  readonly paper: CopyPaper;
  /** The class's setup they were printed with. */
  readonly setup: unknown;
  readonly students: readonly PrintedPages[];
}

/** Keeps a copy of what has just printed. Answers with its id. */
export async function keepCopy(copy: ToKeep): Promise<string> {
  const saved = await ReportIssues.issue({
    cid: copy.classId,
    termId: termOf(copy.report),
    termLabel: copy.reportName,
    paper: copy.paper,
    form: { one: copy.setup },
    students: copy.students.map(({ studentId, name, sheets, html }) => ({ sid: studentId, name, sheets, html })),
  });
  noteChoice();
  return textOf(fieldsOf(saved.entry)['id']);
}

/** Takes a copy away: what it was made of didn't print. */
export function dropCopy(classId: ClassId, id: string): void {
  ReportIssues.remove(classId, id).catch(reportError);
  noteChoice();
}

/** What a copy made here starts with. Today's app shows it too. */
export const OWN_LOOKS = 'data-own-looks';

/** Null when it is on another device and can't be fetched now. */
export async function openCopy(classId: ClassId, id: string): Promise<Copy | null> {
  const found: unknown = await ReportIssues.load(id, classId);
  if (!found) return null;
  const copy = fieldsOf(found);
  const students = listOf(copy['students']).map(row => {
    const { sid, name, sheets, html } = fieldsOf(row);
    return { studentId: toStudentId(sid), name: textOf(name), sheets: Number(sheets) || 1, html: textOf(html) };
  });
  const isOwn = students.every(({ html }) => html.includes(OWN_LOOKS));
  return {
    id,
    name: ReportIssues.label({ issuedAt: textOf(copy['issuedAt']) }),
    paper: copy['paper'] === 'legal' ? 'legal' : 'letter',
    looks: isOwn ? '' : (await import('../shared/report-old-look.ts')).OLD_LOOK,
    students,
  };
}
