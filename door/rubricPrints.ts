// Which students' rubrics have been printed, and which have changed since. A print keeps a fingerprint of what the sheet
// showed. It is made exactly as today's app makes it (data-api/rubricPrints.ts), so one printed there still reads as printed.
import { may } from './access.ts';
import { kept } from './changes.ts';
import type { AssessmentId, ChangeId, ClassId, StudentId } from './ids.ts';
import type { Cell } from './marks.ts';
import { layer } from './parts.ts';
import { keepPress } from './pressed.ts';
import type { SheetStudent } from './printable.ts';
import { readSheetStudents } from './printable.ts';
import { hasDraft, readToReturn, returnGrades } from './returns.ts';
import { workedOn } from './sheetMarks.ts';
import { holdsGrades } from './standing.ts';

/** unscored: nothing to print. changed: the sheet would show something else now. */
export type PrintStands = 'unscored' | 'unprinted' | 'printed' | 'changed';

export interface PrintedStudent extends SheetStudent {
  readonly stands: PrintStands;
  /** "Oct 30", when it was last printed. '' for never. */
  readonly day: string;
  /** The moment, to put them in order. */
  readonly printedAt: string;
}

/** Drafts a print would leave out. */
export interface DraftsLeftOut {
  readonly count: number;
  /** "3 drafts: Avery, Mia and Sam can’t see them yet." */
  readonly who: string;
  readonly students: readonly StudentId[];
}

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
function fingerprint(cell: Cell): string {
  const worked = workedOn(cell);
  if (!worked?.rows.some(({ level }) => level > 0)) return '';
  const { rows, value, feedback, ticked, status } = worked;
  return hashOf(
    JSON.stringify({
      // The 0: competencies at different levels on one row, which a row here never has.
      rows: rows.map(({ row, level, mod }) => [row.id, level, mod, 0, row.comment, row.beyond]),
      overall: value,
      feedback,
      ticked: [...ticked].sort(),
      status,
    }),
  );
}

const dayFormat = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric' });

function standOf(cell: Cell): Pick<PrintedStudent, 'stands' | 'day' | 'printedAt'> {
  const print = layer().printed.last(cell.classId, { work: cell.assessmentId }).get(cell.studentId);
  const printed = { day: print ? dayFormat.format(new Date(print.printedAt)) : '', printedAt: print?.printedAt ?? '' };
  const now = fingerprint(cell);
  if (!now) return { stands: 'unscored', ...printed };
  return { stands: print ? (print.hash === now ? 'printed' : 'changed') : 'unprinted', ...printed };
}

/** The class by last name, and where each student's rubric stands. */
export const readPrints = kept((classId: ClassId, assessmentId: AssessmentId): readonly PrintedStudent[] =>
  readSheetStudents(classId, assessmentId).map(student => ({
    ...student,
    ...standOf({ classId, studentId: student.id, assessmentId }),
  })),
);

/** Where one student's print stands, for the mark beside their name. Only one that was printed is worked out. Null for
    none. */
export const readPrintMark = kept(
  (
    classId: ClassId,
    assessmentId: AssessmentId,
    studentId: StudentId,
  ): Pick<PrintedStudent, 'stands' | 'day'> | null => {
    if (!layer().printed.last(classId, { work: assessmentId }).has(studentId)) return null;
    const { stands, day } = standOf({ classId, studentId, assessmentId });
    return { stands, day };
  },
);

/** Marks each student with something scored as printed now. Null when there was nobody to mark. */
export function markPrinted(
  classId: ClassId,
  assessmentId: AssessmentId,
  studentIds: readonly StudentId[],
): { readonly count: number; readonly change: ChangeId } | null {
  if (!may(classId, 'edit')) return null;
  const marks = studentIds.flatMap(student => {
    const hash = fingerprint({ classId, studentId: student, assessmentId });
    return hash ? { student, hash } : [];
  });
  if (!marks.length) return null;
  const made = layer().printed.keepRubrics(classId, assessmentId, marks);
  return { count: marks.length, change: keepPress({ classId, cell: null, isApart: true }, [made]) };
}

/** For a student who was away when the sheets went back. */
export function markNotPrinted(classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): void {
  if (may(classId, 'edit')) layer().printed.removeRubric(classId, assessmentId, studentId);
}

/** Null when there are none, or the class shows each grade as it is saved. */
export function readDraftsLeftOut(
  classId: ClassId,
  assessmentId: AssessmentId,
  studentIds: readonly StudentId[],
): DraftsLeftOut | null {
  const waiting = holdsGrades(classId) ? readToReturn(classId, assessmentId, studentIds) : null;
  return waiting && { count: waiting.students.length, who: waiting.who, students: waiting.students };
}

/** Returns them. False when any is still a draft: then nothing may print. */
export function returnLeftOut(classId: ClassId, assessmentId: AssessmentId, { students }: DraftsLeftOut): boolean {
  returnGrades(classId, assessmentId, students);
  return !hasDraft(classId, assessmentId, students);
}
