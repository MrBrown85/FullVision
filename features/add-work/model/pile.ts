// The files on the page: each on a student, or waiting for one. Kept only while the page is open.
import type { FileMatch } from '../../../data-api/addWork.ts';
import { MOST_PAGES } from '../../../data-api/addWork.ts';
import type { AssessmentId, StudentId } from '../../../data-api/ids.ts';
import { studentIdNow, toStudentId } from '../../../data-api/ids.ts';
import type { WorkPlace } from '../../../data-api/sameAssessment.ts';
import type { ChoiceMade } from './choices.ts';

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
  /** The other assessment the teacher set it For. Null for the page's own. */
  readonly forPlace: WorkPlace | null;
  /** The page put it on its student by its name, so it is matched again when a second class comes. */
  readonly isByName: boolean;
  /** Its place in the scan it came off, from 1. 0 for a file. */
  readonly scanPlace: number;
  /** The upload this device keeps its pages under, '' for none: they are not lost when the page is left. */
  readonly kept: string;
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
  /** What to do where work is in already. */
  readonly picks: readonly ChoiceMade[];
  /** Those to set to Handed in on paper. */
  readonly onPaper: readonly StudentId[];
}

export const NO_FILES: Pile = { files: [], notes: [], picks: [], onPaper: [] };
export const TOO_MANY = `A piece of work can have ${MOST_PAGES} pages at most.`;

export const forIdOf = ({ forPlace }: PileFile): AssessmentId | null => forPlace?.assessmentId ?? null;

const NEW = {
  studentId: null,
  match: null,
  note: '',
  forPlace: null,
  isByName: false,
  scanPlace: 0,
  kept: '',
} as const;

/** Whether pages fit beside what waits there for the same assessment. */
function hasRoom({ files }: Pile, studentId: StudentId, forId: AssessmentId | null, pages: number): boolean {
  const there = files
    .filter(file => file.studentId === studentId && forIdOf(file) === forId)
    .reduce((sum, file) => sum + file.pages, 0);
  return there + pages <= MOST_PAGES;
}

const withoutNotes = ({ notes }: Pile, ...of: readonly (StudentId | null)[]): Pile['notes'] =>
  notes.filter(({ studentId }) => !of.includes(studentId));

export const noted = (pile: Pile, studentId: StudentId, words: string): Pile => ({
  ...pile,
  notes: [...withoutNotes(pile, studentId), { studentId, words }],
});

/** Files are about to be read for this student: what was said of the last ones goes. */
export const filesGiven = (pile: Pile, studentId: StudentId): Pile => ({
  ...pile,
  notes: withoutNotes(pile, studentId),
});

/** On a student, after what is there. It takes the place of On Paper. */
const placedOn = (pile: Pile, file: PileFile, studentId: StudentId): Pile => ({
  ...pile,
  files: [...pile.files.filter(({ id }) => id !== file.id), { ...file, studentId, match: null, note: '' }],
  onPaper: pile.onPaper.filter(id => id !== studentId),
});

const waits = (pile: Pile, file: PileFile): Pile => ({
  ...pile,
  files: [...pile.files.filter(({ id }) => id !== file.id), { ...file, studentId: null }],
});

/** A file put on a student is theirs, whatever it is called. One that can't be used, or doesn't fit, isn't kept: the row
 * says why. */
export function fileReadFor(pile: Pile, file: ReadFile, givenTo: StudentId): Pile {
  const studentId = studentIdNow(givenTo); // the server may have named them while it was read
  const why = file.refusal || (hasRoom(pile, studentId, null, file.pages) ? '' : TOO_MANY);
  return why ? noted(pile, studentId, why) : placedOn(pile, { ...NEW, ...file }, studentId);
}

/** A file put on the page goes to the student it is certainly named for. Any other waits. */
export function fileRead(pile: Pile, file: ReadFile, match: FileMatch): Pile {
  const [studentId] = match.studentIds;
  const read = { ...NEW, ...file, match };
  if (file.refusal || match.kind !== 'one' || !studentId) return waits(pile, read);
  if (!hasRoom(pile, studentId, null, file.pages)) return waits(pile, { ...read, note: TOO_MANY });
  return { ...placedOn(pile, { ...read, isByName: true }, studentId), notes: withoutNotes(pile, studentId) };
}

/** A piece of the scan, on the student it was named for. One that doesn't fit waits, so no page is lost. */
export function pieceMatched(pile: Pile, file: ReadFile, studentId: StudentId, scanPlace: number): Pile {
  const piece = { ...NEW, ...file, scanPlace };
  if (!hasRoom(pile, studentId, null, file.pages)) return waits(pile, { ...piece, note: TOO_MANY });
  return placedOn(pile, piece, studentId);
}

/** Work the server refused after the teacher had gone on, back on its student. It is whole, so there is no asking for room. */
export const fileKept = (pile: Pile, file: ReadFile, studentId: StudentId, upload: string): Pile =>
  placedOn(pile, { ...NEW, ...file, kept: upload }, studentId);

/** The teacher puts a file on a student, after what is there. One that doesn't fit stays where it was. */
export function fileMoved(pile: Pile, fileId: string, studentId: StudentId): Pile {
  const file = pile.files.find(({ id }) => id === fileId);
  if (!file || file.refusal || file.studentId === studentId) return pile;
  if (!hasRoom(pile, studentId, forIdOf(file), file.pages)) {
    if (file.studentId) return noted(pile, studentId, TOO_MANY);
    return { ...pile, files: pile.files.map(each => (each === file ? { ...file, note: TOO_MANY } : each)) };
  }
  return {
    ...placedOn(pile, { ...file, isByName: false }, studentId),
    notes: withoutNotes(pile, studentId, file.studentId),
  };
}

/** The teacher says which assessment a file on a student is for. Null for the page's own. */
export function fileFor(pile: Pile, fileId: string, forPlace: WorkPlace | null): Pile {
  const file = pile.files.find(({ id }) => id === fileId);
  if (!file?.studentId) return pile;
  if (!hasRoom(pile, file.studentId, forPlace?.assessmentId ?? null, file.pages))
    return noted(pile, file.studentId, TOO_MANY);
  return { ...placedOn(pile, { ...file, forPlace }, file.studentId), notes: withoutNotes(pile, file.studentId) };
}

/** Back among those waiting, for this reason. */
export const fileBack = (pile: Pile, fileId: string, match: FileMatch): Pile => {
  const file = pile.files.find(({ id }) => id === fileId);
  return file ? waits(pile, { ...file, match, isByName: false }) : pile;
};

export function filesOff(pile: Pile, fileIds: readonly string[]): Pile {
  const from = pile.files.filter(({ id }) => fileIds.includes(id)).map(({ studentId }) => studentId);
  return {
    ...pile,
    files: pile.files.filter(({ id }) => !fileIds.includes(id)),
    notes: withoutNotes(pile, ...from),
  };
}

/** Waits until Add Work is pressed. A second press takes it back. */
export const paperPressed = (pile: Pile, studentId: StudentId): Pile => ({
  ...pile,
  onPaper: pile.onPaper.includes(studentId)
    ? pile.onPaper.filter(id => id !== studentId)
    : [...pile.onPaper, studentId],
});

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
    picks: pile.picks.map(pick => ({ ...pick, studentId: now(pick.studentId) })),
    onPaper: pile.onPaper.map(now),
  };
}
