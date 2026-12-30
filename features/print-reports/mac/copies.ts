// What the Mac app does with a print: the drafts it leaves out, and the copies kept of it. The app prints the pages, and
// the engine keeps them.
import type { Fields } from '../../../data-api/check.ts';
import { fieldsOf, listOf, textOf } from '../../../data-api/check.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { toClassId, toStudentId } from '../../../data-api/ids.ts';
import type { CopyListed, ToKeep } from '../../../data-api/reportCopies.ts';
import { keepCopy, openCopy, readCopies, readPrinted } from '../../../data-api/reportCopies.ts';
import { readReportBadges, readReportRoster } from '../../../data-api/reportRoster.ts';
import type { RosterBadge } from '../../../data-api/roster.ts';
import type { DraftsLeftOut, Unconfirmed } from '../../../data-api/reportPrint.ts';
import { draftsLeftOut, isAnyRefused, readUnconfirmedIn, returnDrafts } from '../../../data-api/reportPrint.ts';
import { draftsTitle } from '../model/printing.ts';

interface DraftPiece {
  readonly title: string;
  /** "3 drafts: Avery, Mia and Sam can’t see them yet." */
  readonly who: string;
}

interface DraftsAsked {
  readonly title: string;
  readonly pieces: readonly DraftPiece[];
}

/** The last press of Print. */
interface Press {
  readonly classId: ClassId;
  readonly report: number;
  readonly students: readonly StudentId[];
  /** The drafts the teacher was asked about: exactly those are returned. */
  readonly drafts: DraftsLeftOut | null;
  /** The Returns the server has yet to answer for, this print's and any before it. */
  readonly returned: readonly Unconfirmed[];
}
let press: Press | null = null;

/** Asked at each press of Print. Null when these reports leave out none. */
export function readDraftsLeftOut(
  classId: ClassId,
  report: number,
  students: readonly StudentId[],
): DraftsAsked | null {
  const drafts = draftsLeftOut(classId, report, students);
  press = { classId, report, students, drafts, returned: readUnconfirmedIn(classId, report, students) };
  return (
    drafts && {
      title: draftsTitle(drafts.count),
      pieces: drafts.pieces.map(({ title, who }) => ({ title, who })),
    }
  );
}

/** Returns the ones asked about. False when any is still a draft after it: then nothing may print. */
export function draftsReturned(): boolean {
  const last = press;
  if (!last?.drafts || !returnDrafts(last.classId, last.drafts)) return false;
  const { classId, report, students, returned } = last;
  press = { ...last, drafts: null, returned: [...returned, ...readUnconfirmedIn(classId, report, students)] };
  return true;
}

/** Asked once the class is up to date, or the teacher prints all the same. False when the server has refused a Return this
    print waited for: then nothing may print. */
export const isStillReturned = (): boolean => !press || !isAnyRefused(press.classId, press.returned);

interface GradesBeside {
  readonly studentId: StudentId;
  readonly badges: readonly RosterBadge[];
}

/** The grades beside the names, as of the report's last day. */
export const readGradesTo = (classId: ClassId, report: number): readonly GradesBeside[] =>
  readReportRoster(classId, report).map(({ id }) => ({ studentId: id, badges: readReportBadges(classId, id, report) }));

export const readCopiesOf = (classId: ClassId, report: number): readonly CopyListed[] =>
  readCopies(classId, String(report));

/** When each student was last printed, for the Print box, as text. */
export const readPrintedBefore = (classId: ClassId, report: number): string =>
  JSON.stringify({
    before: readPrinted(classId, String(report)),
    last: readCopies(classId, String(report))[0]?.name ?? '',
  });

/** Keeps the pages that have just printed, as the web view gave them. Answers with the copy's id. */
export const copyKept = (copy: string): Promise<string> => keepCopy(copyOf(fieldsOf(JSON.parse(copy))));

const copyOf = ({ classId, report, reportName, paper, setup, students }: Fields): ToKeep => ({
  classId: toClassId(classId),
  report: Number(report),
  reportName: textOf(reportName),
  paper: paper === 'legal' ? 'legal' : 'letter',
  setup,
  students: listOf(students)
    .map(fieldsOf)
    .map(({ studentId, name, sheets, html }) => ({
      studentId: toStudentId(studentId),
      name: textOf(name),
      sheets: Number(sheets),
      html: textOf(html),
    })),
});

/** A printed copy as text, for the web view. '' when it is on another device and can't be fetched now. */
export async function copyOpened(classId: ClassId, id: string): Promise<string> {
  const copy = await openCopy(classId, id);
  return copy ? JSON.stringify(copy) : '';
}
