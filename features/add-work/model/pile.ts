// The files on the page: each on a student, or waiting for one. Kept only while the page is open.
import type { FileMatch } from '../../../data-api/addWork.ts';
import { MOST_PAGES } from '../../../data-api/addWork.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import { studentIdNow, toStudentId } from '../../../data-api/ids.ts';

/** A file once it is read. */
export interface ReadFile {
  /** The page's own name for it. */
  readonly id: string;
  readonly name: string;
  /** None when it can't be used. */
  readonly pages: number;
  /** Why it can't be used, '' when it can. */
  readonly refusal: string;
}

export interface PileFile extends ReadFile {
  /** Null while it waits. */
  readonly studentId: StudentId | null;
  /** Null once the teacher has placed it. */
  readonly match: FileMatch | null;
  /** Why it couldn't go where it was put. */
  readonly note: string;
}

/** What went wrong with files put on one student. */
interface RowNote {
  readonly studentId: StudentId;
  readonly words: string;
}

export interface Pile {
  /** A student's own are in the order they were put there, and so are those waiting. */
  readonly files: readonly PileFile[];
  readonly notes: readonly RowNote[];
}

export const NO_FILES: Pile = { files: [], notes: [] };
const TOO_MANY = `A piece of work can have ${MOST_PAGES} pages at most.`;

function hasRoom({ files }: Pile, studentId: StudentId, pages: number): boolean {
  const there = files.filter(file => file.studentId === studentId).reduce((sum, file) => sum + file.pages, 0);
  return there + pages <= MOST_PAGES;
}

const withoutNotes = ({ notes }: Pile, ...of: readonly (StudentId | null)[]): Pile['notes'] =>
  notes.filter(({ studentId }) => !of.includes(studentId));

const noted = (pile: Pile, studentId: StudentId, words: string): Pile => ({
  ...pile,
  notes: [...withoutNotes(pile, studentId), { studentId, words }],
});

/** Files are about to be read for this student: what was said of the last ones goes. */
export const filesGiven = (pile: Pile, studentId: StudentId): Pile => ({
  ...pile,
  notes: withoutNotes(pile, studentId),
});

/** A file put on a student is theirs, whatever it is called. One that can't be used, or doesn't fit, isn't kept. */
export function fileReadFor(pile: Pile, file: ReadFile, givenTo: StudentId): Pile {
  const studentId = studentIdNow(givenTo); // the server may have named them while it was read
  if (file.refusal) return noted(pile, studentId, file.refusal);
  if (!hasRoom(pile, studentId, file.pages)) return noted(pile, studentId, TOO_MANY);
  return { ...pile, files: [...pile.files, { ...file, studentId, match: null, note: '' }] };
}

/** A file put on the page goes to the student it is certainly named for. Any other waits. */
export function fileRead(pile: Pile, file: ReadFile, match: FileMatch): Pile {
  const [studentId] = match.studentIds;
  const waits = (note: string): Pile => ({
    ...pile,
    files: [...pile.files, { ...file, studentId: null, match, note }],
  });
  if (file.refusal || match.kind !== 'one' || !studentId) return waits('');
  if (!hasRoom(pile, studentId, file.pages)) return waits(TOO_MANY);
  return {
    files: [...pile.files, { ...file, studentId, match: null, note: '' }],
    notes: withoutNotes(pile, studentId),
  };
}

/** The teacher puts a file on a student, after what is there. One that doesn't fit stays where it was. */
export function fileMoved(pile: Pile, fileId: string, studentId: StudentId): Pile {
  const file = pile.files.find(({ id }) => id === fileId);
  if (!file || file.refusal || file.studentId === studentId) return pile;
  if (!hasRoom(pile, studentId, file.pages)) {
    if (file.studentId) return noted(pile, studentId, TOO_MANY);
    return { ...pile, files: pile.files.map(each => (each === file ? { ...file, note: TOO_MANY } : each)) };
  }
  return {
    files: [...pile.files.filter(each => each !== file), { ...file, studentId, match: null, note: '' }],
    notes: withoutNotes(pile, studentId, file.studentId),
  };
}

export function fileOff(pile: Pile, fileId: string): Pile {
  const from = pile.files.find(({ id }) => id === fileId)?.studentId ?? null;
  return { files: pile.files.filter(({ id }) => id !== fileId), notes: withoutNotes(pile, from) };
}

/** A new student's id is now the server's. */
export function studentNamed(pile: Pile, from: string, to: string): Pile {
  const now = (id: StudentId): StudentId => (id === from ? toStudentId(to) : id);
  return {
    files: pile.files.map(file => ({
      ...file,
      studentId: file.studentId && now(file.studentId),
      match: file.match && { ...file.match, studentIds: file.match.studentIds.map(now) },
    })),
    notes: pile.notes.map(note => ({ ...note, studentId: now(note.studentId) })),
  };
}
