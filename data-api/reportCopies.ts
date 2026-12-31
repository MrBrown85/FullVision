// The copies kept of the reports that were printed: each student's pages as they went home. They come when one is opened.
import { ReportIssues } from '../shared/report-copies.ts';
import type { CopyId } from '../layer/ids.ts';
import { kept } from './changes.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';

type CopyPaper = 'letter' | 'legal';

export interface CopyListed {
  readonly id: string;
  /** "Printed Oct 20, 3:40 p.m." */
  readonly name: string;
}

interface PrintedPages {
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

export interface ToKeep {
  readonly classId: ClassId;
  readonly report: number;
  readonly reportName: string;
  readonly paper: CopyPaper;
  /** The class's setup they were printed with. */
  readonly setup: unknown;
  readonly students: readonly PrintedPages[];
}

/** What a copy made here starts with. Today's app shows it too. */
const OWN_LOOKS = 'data-own-looks';

export { OWN_LOOKS };

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the page hands back the id it was given
const asCopy = (id: string): CopyId => id as CopyId;

const nameOf = (printedAt: string): string => ReportIssues.label({ issuedAt: printedAt });

/** What was printed of this report, the newest first. */
export const readCopies = kept((classId: ClassId, report: string): readonly CopyListed[] =>
  layer()
    .printed.copies(classId, Number(report))
    .map(({ id, printedAt }) => ({ id, name: nameOf(printedAt) })),
);

/** The list comes with the class. */
export const loadCopies = async (_classId: ClassId): Promise<void> => undefined;

/** What a student's pages come to. The day in "As of" is left out, so another day alone is no change. */
export const markOfPages = (html: string): string => ReportIssues.hash(html);

/** Each student's, in the last copy they were printed in. */
export const readPrinted = kept((classId: ClassId, report: string): Readonly<Record<StudentId, string | undefined>> =>
  Object.fromEntries(
    [...layer().printed.last(classId, { report: Number(report) })].map(([id, { hash }]) => [id, hash]),
  ),
);

/** Keeps a copy of what has just printed. Answers with its id. */
export async function keepCopy({ classId, report, paper, students }: ToKeep): Promise<string> {
  const pages = students.map(({ studentId, sheets, html }) => ({
    student: studentId,
    sheets,
    hash: markOfPages(html),
    pages: html,
  }));
  return Promise.resolve(layer().printed.keep(classId, { report, paper }, pages).id);
}

/** Takes a copy away: what it was made of didn't print. */
export const dropCopy = (classId: ClassId, id: string): void => void layer().printed.remove(classId, asCopy(id));

/** Null when it can't be fetched now. */
export async function openCopy(classId: ClassId, id: string): Promise<Copy | null> {
  const { printed, things } = layer();
  const reports = new Set(things.list(classId, 'printed').map(({ report }) => report ?? 0));
  const copy = [...reports].flatMap(report => printed.copies(classId, report)).find(each => each.id === id);
  const pages = copy && (await printed.open(classId, copy.id).catch(() => null));
  if (!copy || !pages) return null;
  const students = copy.students.map(({ student, sheets }) => ({
    studentId: student,
    name: '',
    sheets: sheets || 1,
    html: pages.get(student) ?? '',
  }));
  const isOwn = students.every(({ html }) => html.includes(OWN_LOOKS));
  return {
    id,
    name: nameOf(copy.printedAt),
    paper: copy.paper,
    looks: isOwn ? '' : (await import('../shared/report-old-look.ts')).OLD_LOOK,
    students,
  };
}
