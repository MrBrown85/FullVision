// Everything Add Work for the Class says: one rule answers for the whole page, on the web and on the Mac.
import type { Receiver, WorkIn } from '../../../data-api/addWork.ts';
import { readReceivers, readWorkInState } from '../../../data-api/addWork.ts';
import { readAssessment } from '../../../data-api/assessments.ts';
import { rowKeyOf } from '../../../data-api/changes.ts';
import type { ClassState } from '../../../data-api/classes.ts';
import { readClass, readClassState } from '../../../data-api/classes.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { studentIdNow } from '../../../data-api/ids.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { StudentChoice } from './find.ts';
import { LABELS } from './labels.ts';
import { whyWords } from './match.ts';
import type { Pile, PileFile } from './pile.ts';

/** The files still being read. */
export interface BeingRead {
  /** Those put on the page: "Reading 3 of 28…". */
  readonly done: number;
  readonly all: number;
  /** Whose own files are being read. */
  readonly studentIds: readonly StudentId[];
}

interface PlacedFile {
  readonly id: string;
  readonly name: string;
  /** "3 Pages" */
  readonly pages: string;
}

export interface WorkRow extends StudentChoice {
  readonly shortName: string;
  readonly files: readonly PlacedFile[];
  readonly isReading: boolean;
  /** What its button says. */
  readonly choose: string;
  /** The same, to a screen reader. */
  readonly spoken: string;
  /** The button's words while files, or a file from another row, are held over it. */
  readonly addHere: string;
  readonly moveHere: string;
  readonly note: string;
  /** "2 Photos, Oct 30" */
  readonly alreadyIn: string;
}

/** A student to press for a waiting file: "Yes, Mateo". */
interface FileOffer {
  readonly key: string;
  readonly studentId: StudentId;
  readonly words: string;
}

export interface WaitingFile extends PlacedFile {
  readonly isRefused: boolean;
  readonly why: string;
  readonly note: string;
  /** "Is this Mateo?" */
  readonly ask: string;
  readonly offers: readonly FileOffer[];
}

/** In place of the students. */
interface NobodyHere {
  readonly title: string;
  readonly hint: string;
  readonly canTryAgain: boolean;
}

export interface AddWorkPage {
  /** "Cell Lab · Science 8 · 28 Students" */
  readonly about: string;
  readonly nobody: NobodyHere | null;
  /** What is already in didn't come, so no row says that nothing is. */
  readonly isWorkMissing: boolean;
  readonly rows: readonly WorkRow[];
  readonly waiting: readonly WaitingFile[];
  /** "3 Files", '' for none. */
  readonly waitingCount: string;
  readonly waitingHint: string;
  /** "Reading 3 of 28…" */
  readonly reading: string;
  /** "3 ready to add · 2 files waiting · 12 students with nothing to add stay Not In" */
  readonly counts: string;
}

/** A count on its own has a capital; one in a sentence has none. */
const plural = (count: number, one: string): string => `${count} ${one}${count === 1 ? '' : 's'}`;

const NONE: NobodyHere = { title: 'No Students Yet', hint: 'Add students to the class first.', canTryAgain: false };
const NOT_TAKEN: NobodyHere = {
  title: 'Work Can’t Be Added Here',
  hint: 'This assessment may be a draft, a reading benchmark, or graded only in groups.',
  canTryAgain: false,
};
const WAITS: Readonly<Record<Exclude<ClassState, 'here' | 'offline'>, NobodyHere>> = {
  coming: { title: 'Loading this class…', hint: '', canTryAgain: false },
  unchecked: { title: 'Checking for updates…', hint: '', canTryAgain: false },
  failed: {
    title: 'This Class Didn’t Load',
    hint: 'Check your internet connection, then try again. Nothing you saved is lost.',
    canTryAgain: true,
  },
};

/** Only a class that is here, or offline with its saved copy, may be said to have nobody. */
function whyNobody(classId: ClassId): NobodyHere {
  const state = readClass(classId) ? readClassState(classId) : 'here';
  if (state !== 'here' && state !== 'offline') return WAITS[state];
  return readClass(classId) && !readStudents(classId, 'lastName').length ? NONE : NOT_TAKEN;
}

function alreadyIn(work: WorkIn | null): string {
  if (!work) return 'Nothing in';
  const { isOnPaper, photos, links, day } = work;
  if (isOnPaper) return 'Handed in on paper';
  const what = photos ? plural(photos, 'Photo') : links ? plural(links, 'Link') : 'Handed in';
  return day ? `${what}, ${day}` : what;
}

const placed = ({ id, name, pages }: PileFile): PlacedFile => ({
  id,
  name: name || 'File',
  pages: pages ? plural(pages, 'Page') : '',
});

const offerTo = (studentId: StudentId, words: string): FileOffer => ({ key: rowKeyOf(studentId), studentId, words });

function waitingFile(file: PileFile, byId: ReadonlyMap<StudentId, Receiver>): WaitingFile {
  const { match, note, refusal } = file;
  const fit = refusal ? [] : (match?.studentIds ?? []).flatMap(id => byId.get(id) ?? []);
  const [first] = fit;
  // One student, and not placed: there was no room there, so it isn't offered there again.
  const isAsked = first !== undefined && match?.kind === 'close';
  const offers = match?.kind === 'many' ? fit.map(({ studentId, name }) => offerTo(studentId, name)) : [];
  return {
    ...placed(file),
    isRefused: refusal !== '',
    why: refusal || (match ? whyWords(match) : 'Choose where it goes.'),
    note,
    ask: isAsked ? `Is this ${first.shortName}?` : '',
    offers: isAsked ? [offerTo(first.studentId, `Yes, ${first.shortName}`)] : offers,
  };
}

function rowOf(receiver: Receiver, pile: Pile, isReading: boolean, isWorkKnown: boolean): WorkRow {
  const { studentId, name, shortName, work } = receiver;
  const files = pile.files.filter(file => file.studentId === studentId).map(placed);
  const isEmpty = !files.length && !isReading;
  return {
    key: rowKeyOf(studentId),
    studentId,
    name,
    shortName,
    files,
    isReading,
    choose: isEmpty ? 'Drop here, or click to choose' : 'Add More…',
    spoken: `${isEmpty ? 'Choose files' : 'Add more files'} for ${shortName}`,
    addHere: `Drop to Add for ${shortName}`,
    moveHere: `Drop to Move to ${shortName}`,
    note: pile.notes.find(note => note.studentId === studentId)?.words ?? '',
    alreadyIn: isWorkKnown || work ? alreadyIn(work) : '',
  };
}

function countsOf(ready: number, waiting: number, notIn: number): string {
  const stay =
    notIn === 1 ? '1 student with nothing to add stays Not In' : `${notIn} students with nothing to add stay Not In`;
  return [ready && `${ready} ready to add`, waiting && `${plural(waiting, 'file')} waiting`, notIn && stay]
    .filter(Boolean)
    .join(' · ');
}

export function readAddWork(classId: ClassId, assessmentId: AssessmentId, pile: Pile, reading: BeingRead): AddWorkPage {
  const receivers = readReceivers(classId, assessmentId) ?? [];
  const byId = new Map(receivers.map(receiver => [receiver.studentId, receiver]));
  const workState = readWorkInState(classId);
  const isWorkKnown = workState === 'here';
  const beingRead = new Set(reading.studentIds.map(studentIdNow));
  const rows = receivers.map(each => rowOf(each, pile, beingRead.has(each.studentId), isWorkKnown));
  // A student who has left the page gives their files back.
  const waiting = pile.files.filter(({ studentId }) => !studentId || !byId.has(studentId));
  const usable = waiting.filter(({ refusal }) => !refusal).length;
  const notIn = isWorkKnown ? rows.filter(row => !row.files.length && !byId.get(row.studentId)?.work).length : 0;
  const title = readAssessment(classId, assessmentId)?.title;
  const people = receivers.length ? plural(receivers.length, 'Student') : '';
  return {
    about: [title, readClass(classId)?.name, people].filter(Boolean).join(' · '),
    nobody: receivers.length ? null : whyNobody(classId),
    isWorkMissing: receivers.length > 0 && workState === 'failed',
    rows,
    waiting: waiting.map(file => waitingFile(file, byId)),
    waitingCount: usable ? plural(usable, 'File') : '',
    waitingHint: waiting.length ? LABELS.dragHint : LABELS.noneWaiting,
    reading: reading.all ? `Reading ${Math.min(reading.done + 1, reading.all)} of ${reading.all}…` : '',
    counts: countsOf(rows.filter(({ files }) => files.length).length, usable, notIn),
  };
}
