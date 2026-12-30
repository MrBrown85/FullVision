// Which students' rubrics have been printed, and which have changed since. A print keeps a fingerprint of what the sheet
// showed. It is made exactly as today's app makes it (teacher/rubric-print.ts), so both agree on every device.
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import { listOf, textOf } from './check.ts';
import type { AssessmentId, ChangeId, ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { getReturnSettings } from '../shared/data-draft-returned.ts';
import { getRubricPrint, setRubricPrints } from '../shared/data-rubrics.ts';
import { GradeState } from '../shared/grade-state.ts';
import type { SheetStudent } from './printable.ts';
import { canPrint, readSheetStudents } from './printable.ts';
import { asHandout, readWorked } from './rubricSheets.ts';
import { returnGrades } from './returns.ts';
import { remember } from './undo.ts';

/** cyrb53, as 14 hex digits: it only tells one sheet's words from another's. */
function hashOf(text: string): string {
  let one = 0xdeadbeef;
  let two = 0x41c6ce57;
  for (let at = 0; at < text.length; at += 1) {
    const code = text.charCodeAt(at);
    one = Math.imul(one ^ code, 2654435761);
    two = Math.imul(two ^ code, 1597334677);
  }
  one = Math.imul(one ^ (one >>> 16), 2246822507) ^ Math.imul(two ^ (two >>> 13), 3266489909);
  two = Math.imul(two ^ (two >>> 16), 2246822507) ^ Math.imul(one ^ (one >>> 13), 3266489909);
  return `00000000000000${(4294967296 * (2097151 & two) + (one >>> 0)).toString(16)}`.slice(-14);
}

/** '' with no level on it. */
const fingerprint = asHandout((classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): string => {
  const worked = readWorked(classId, assessmentId, studentId);
  if (!worked?.rows.some(({ level }) => level > 0)) return '';
  return hashOf(
    JSON.stringify({
      rows: worked.rows.map(({ row, level, mod, isMixed }) => [
        row.id,
        level,
        mod,
        isMixed ? 1 : 0,
        row.comment,
        row.beyond,
      ]),
      overall: worked.value,
      feedback: worked.feedback,
      ticked: [...worked.ticked].sort(),
      status: worked.status,
    }),
  );
});

/** unscored: nothing to print. changed: the sheet would show something else now. */
export type PrintStands = 'unscored' | 'unprinted' | 'printed' | 'changed';

export interface PrintedStudent extends SheetStudent {
  readonly stands: PrintStands;
  /** "Oct 30", when it was last printed. '' for never. */
  readonly day: string;
  /** The moment, to put them in order. */
  readonly printedAt: string;
}

const dayFormat = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric' });

function standOf(
  classId: ClassId,
  assessmentId: AssessmentId,
  studentId: StudentId,
): Pick<PrintedStudent, 'stands' | 'day' | 'printedAt'> {
  const print = getRubricPrint(classId, studentId, assessmentId);
  const day = print ? dayFormat.format(new Date(print.at)) : '';
  const now = fingerprint(classId, assessmentId, studentId);
  const printed = { day, printedAt: print?.at ?? '' };
  if (!now) return { stands: 'unscored', ...printed };
  return { stands: print ? (print.hash === now ? 'printed' : 'changed') : 'unprinted', ...printed };
}

/** The class by last name, and where each student's rubric stands. */
export const readPrints = asHandout((classId: ClassId, assessmentId: AssessmentId): readonly PrintedStudent[] =>
  readSheetStudents(classId, assessmentId).map(student => ({
    ...student,
    ...standOf(classId, assessmentId, student.id),
  })),
);

/** Where one student's print stands, for the mark beside their name. Only one that was printed is worked out. Null for
    none, and while the class's returned grades haven't loaded. */
export const readPrintMark = kept(
  (
    classId: ClassId,
    assessmentId: AssessmentId,
    studentId: StudentId,
  ): Pick<PrintedStudent, 'stands' | 'day'> | null => {
    if (!getRubricPrint(classId, studentId, assessmentId) || !canPrint(classId)) return null;
    const { stands, day } = standOf(classId, assessmentId, studentId);
    return { stands, day };
  },
);

type Prints = Parameters<typeof setRubricPrints>[2];

function setPrints(classId: ClassId, assessmentId: AssessmentId, prints: Prints): void {
  setRubricPrints(classId, assessmentId, prints);
  noteChoice();
}

/** Marks each student with something scored as printed now. Null when there was nobody to mark. */
export function markPrinted(
  classId: ClassId,
  assessmentId: AssessmentId,
  studentIds: readonly StudentId[],
): { readonly count: number; readonly change: ChangeId } | null {
  if (!may(classId, 'edit')) return null;
  const at = new Date().toISOString();
  const marks = studentIds.flatMap(sid => {
    const hash = fingerprint(classId, assessmentId, sid);
    return hash ? { sid, hash, at } : [];
  });
  if (!marks.length) return null;
  const before: Prints = marks.map(({ sid }) => ({ sid, hash: null, ...getRubricPrint(classId, sid, assessmentId) }));
  setPrints(classId, assessmentId, marks);
  const change = remember({
    classId,
    cell: null,
    isApart: true,
    stands: () => marks.every(({ sid }) => getRubricPrint(classId, sid, assessmentId)?.at === at),
    takeBack: () => {
      setPrints(classId, assessmentId, before);
      return () => {
        setPrints(classId, assessmentId, marks);
        return true;
      };
    },
  });
  return { count: marks.length, change };
}

/** For a student who was away when the sheets went back. */
export function markNotPrinted(classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): void {
  if (may(classId, 'edit')) setPrints(classId, assessmentId, [{ sid: studentId, hash: null }]);
}

/** Drafts a print would leave out. */
export interface DraftsLeftOut {
  readonly count: number;
  /** "3 drafts: Avery, Mia and Sam can’t see them yet." */
  readonly who: string;
  readonly students: readonly StudentId[];
}

/** Null when there are none, or the class shows each grade as it is saved. */
export function readDraftsLeftOut(
  classId: ClassId,
  assessmentId: AssessmentId,
  studentIds: readonly StudentId[],
): DraftsLeftOut | null {
  if (!GradeState.holds(getReturnSettings(classId))) return null;
  const students = listOf(GradeState.draftsReturned(classId, assessmentId, [...studentIds])).map(toStudentId);
  if (!students.length) return null;
  return { count: students.length, who: textOf(GradeState.draftsSentence(classId, students)), students };
}

/** Whether none of them is a draft now. A Return is laid on at once, and comes off again if the server refuses it. */
export const isLeftOutReturned = (classId: ClassId, assessmentId: AssessmentId, { students }: DraftsLeftOut): boolean =>
  !listOf(GradeState.draftsIn(classId, assessmentId, [...students])).length;

/** Returns them. False when any is still a draft: then nothing may print. */
export function returnLeftOut(classId: ClassId, assessmentId: AssessmentId, drafts: DraftsLeftOut): boolean {
  returnGrades(classId, assessmentId, drafts.students);
  return isLeftOutReturned(classId, assessmentId, drafts);
}
