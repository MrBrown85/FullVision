// The work on the iPhone's grader card: what came in, or what to do with nothing in; marks on its pages; and comments on
// its writing. It is the work's side of the Grader (workShown.ts), said in what fits on a phone.
import type { PaperLevel } from '../../../data-api/handIn.ts';
import { readGradeUnits } from '../../../data-api/groups.ts';
import type { HandInId, MarkId, PageId, PinId } from '../../../data-api/ids.ts';
import type { Cell } from '../../../data-api/marks.ts';
import { readMark } from '../../../data-api/marks.ts';
import type { Ink, MarkedPage, PageMark, PagePoint } from '../../../data-api/pageMarks.ts';
import { keepsMarks, loadMarks, openPage, readPageMarks, readWhoSees } from '../../../data-api/pageMarks.ts';
import type { Pin } from '../../../data-api/pins.ts';
import { readHandedIn } from '../../../data-api/studentHandIns.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { KeptWorkFile, WorkLink } from '../../../data-api/workFiles.ts';
import type { OpenedWriting } from '../../../data-api/writing.ts';
import { openWriting } from '../../../data-api/writing.ts';
import { markUpOf, REFUSED } from './markUp.ts';
import { pinBegun, pinEdited, pinKept, pinRemoved, pinsOpened, pinsSaved, pinsShown, pinTyped } from './pinSession.ts';
import type { GraderPlace } from './queue.ts';
import { openUnit } from './queue.ts';
import { WORK_DOOR, workOf } from './workShown.ts';

type PhoneMarkKind = 'pen' | 'highlight' | 'tick' | 'cross' | 'note';

/** One of the teacher's marks on a page. */
interface PhonePageMark {
  readonly id: MarkId;
  readonly kind: PhoneMarkKind;
  readonly ink: Ink;
  /** A line's thickness, as a share of the page's width. 0 for the rest. */
  readonly width: number;
  /** A line's places. A tick's, a cross's or a note's one. */
  readonly points: readonly PagePoint[];
  /** A note's words. */
  readonly text: string;
}

interface PhoneWorkPage {
  readonly id: PageId;
  /** "Page 1 of Dee’s work", as a screen reader says it. */
  readonly name: string;
  readonly marks: readonly PhonePageMark[];
}

interface PhoneWorkWriting {
  readonly id: HandInId;
  /** "Ana Avila’s Writing", where two or more of a group wrote. */
  readonly by: string;
  /** Its first lines, the title first. */
  readonly lines: readonly string[];
}

/** With nothing in. */
interface PhoneNothingIn {
  /** "Add Work for Dee". */
  readonly title: string;
  /** "7 Days Late". '' for none. */
  readonly late: string;
  /** "Set Dee To". '' where there are no levels to set. */
  readonly setTo: string;
  readonly levels: readonly PaperLevel[];
}

interface PhoneCardWork {
  /** "Handed In Oct 30, 8:41 pm · 2 photos". */
  readonly line: string;
  /** That it is on its way, or didn't come. '' for neither. */
  readonly said: string;
  readonly offersAgain: boolean;
  readonly pages: readonly PhoneWorkPage[];
  /** The pages can be marked. */
  readonly takesMarks: boolean;
  readonly writings: readonly PhoneWorkWriting[];
  readonly hasRecording: boolean;
  readonly files: readonly KeptWorkFile[];
  readonly links: readonly WorkLink[];
  readonly note: string;
  readonly nothingIn: PhoneNothingIn | null;
}

const LINES = 5;

/** A tick, a cross and a note have one place, and a note no colour of its own. */
function phoneMark(mark: PageMark): PhonePageMark {
  if ('points' in mark) {
    const { id, type, color, width, points } = mark;
    return { id, kind: type, ink: color, width, points, text: '' };
  }
  const one = { id: mark.id, kind: mark.type, width: 0, points: [mark.at] };
  return mark.type === 'note' ? { ...one, ink: 'red', text: mark.text } : { ...one, ink: mark.color, text: '' };
}

function markFrom({ id, kind, ink, width, points, text }: PhonePageMark): readonly PageMark[] {
  if (kind === 'pen' || kind === 'highlight') return [{ id, type: kind, color: ink, width, points }];
  const [at] = points;
  if (!at) return [];
  return kind === 'note' ? [{ id, type: 'note', text, at }] : [{ id, type: kind, color: ink, at }];
}

/** A phone has no room for who else has the same photo, and shows a group's one hand-in where some rows are each
 * student's. */
const DOOR = { ...WORK_DOOR, readRowsApart: () => null, readSamePhoto: () => [] };

const placeOf = ({ classId, assessmentId, studentId }: Cell): GraderPlace => ({
  classId,
  assessmentId,
  studentId,
  order: [],
  byGroup: false,
  opened: null,
  isFirst: false,
});

/** Null where the card shows no work: the piece takes none, a group has nothing in or each hands in their own, or the
 * student is Excused with nothing in. */
export function readPhoneWork(cell: Cell): PhoneCardWork | null {
  const { classId, assessmentId } = cell;
  const place = placeOf(cell);
  const unit = openUnit(place, { readGradeUnits, readStudents });
  if (!unit) return null;
  const students = readStudents(classId, 'lastName');
  const { work } = workOf(place, { ...cell, studentId: unit.studentId }, unit, students, DOOR);
  if (!work || work.whose.length || (unit.group && !work.isIn)) return null;
  if (!work.isIn && work.add && readMark(cell).status === 'excused') return null;
  const called = students.find(({ id }) => id === unit.studentId)?.shortName ?? '';
  const linesOf = (id: HandInId) => {
    const by = readWriters(cell).find(writer => writer.id === id)?.studentId;
    return by ? (readHandedIn(classId, by, assessmentId)?.writing.slice(0, LINES) ?? []) : [];
  };
  return {
    line: work.isIn ? (work.chip?.line ?? '') : '',
    said: work.isIn && !work.offersAgain ? '' : work.said,
    offersAgain: work.offersAgain,
    pages: work.pages.map(({ id }, at) => ({
      id,
      name: `Page ${at + 1} of ${called}’s work`,
      marks: readPageMarks(classId, id).map(phoneMark),
    })),
    takesMarks: work.markUp !== null,
    writings: work.writings.map(({ id, by }) => ({ id, by, lines: linesOf(id) })),
    hasRecording: work.recording !== null,
    files: work.files.map(({ id, what, app, button }) => ({ id, what, app, button })),
    links: work.links,
    note: work.note?.text ?? '',
    nothingIn: work.add && { title: work.add.title, late: work.late, setTo: work.add.setTo, levels: work.add.levels },
  };
}

const readWriters = ({ classId, studentId, assessmentId }: Cell) =>
  WORK_DOOR.readStudentWork(classId, studentId, assessmentId)?.sent?.writings ?? [];

/* ── Mark Up ──────────────────────────────────────────────────── */

interface PhoneMarking {
  readonly marks: readonly PhonePageMark[];
  /** "Dee sees these marks and notes when you return the work." */
  readonly sees: string;
}

/** The page being marked. The phone saves it whole, at Done and when it turns the page. */
let marking: { readonly page: PageId; readonly opened: MarkedPage } | null = null;

/** The page's marks as the server has them now. Null where the class keeps none: nothing may be drawn over them. */
export async function phoneMarkingBegun(cell: Cell, page: PageId): Promise<PhoneMarking | null> {
  const { classId, assessmentId, studentId } = cell;
  marking = null;
  if (!keepsMarks(classId)) return null;
  await loadMarks(classId, assessmentId).catch(() => false); // with no internet, those kept here
  const opened = openPage(classId, page);
  marking = { page, opened };
  const unit = readGradeUnits(classId, assessmentId)?.find(({ members }) => members.includes(studentId));
  const student = readStudents(classId, 'lastName').find(({ id }) => id === studentId);
  const name = unit?.group || (student?.shortName ?? '');
  const who = readWhoSees(classId, assessmentId);
  return {
    marks: opened.marks.map(phoneMark),
    sees: who === 'now' ? `${name} sees these marks and notes once you tap Done.` : markUpOf(who, name).tip,
  };
}

interface PhoneMarksKept {
  /** Why they weren't. '' when they were. */
  readonly said: string;
  /** Another device's are there now: the page is to be opened again. */
  readonly isChanged: boolean;
}

export async function phoneMarksKept(page: PageId, marks: readonly PhonePageMark[]): Promise<PhoneMarksKept> {
  if (marking?.page !== page) return { said: REFUSED.failed, isChanged: false };
  const { result } = await marking.opened.save(marks.flatMap(markFrom));
  const isKept = result === 'saved' || result === 'skipped';
  return { said: isKept ? '' : REFUSED[result], isChanged: result === 'changed' };
}

/* ── Comments on the writing ──────────────────────────────────── */

interface PhoneWriting {
  readonly writing: OpenedWriting;
  readonly pins: readonly Pin[];
  /** False when its comments can't be read, so none can be made. */
  readonly takesPins: boolean;
}

/** Null when it can't be had. */
export async function phoneWritingOpened(cell: Cell, id: HandInId): Promise<PhoneWriting | null> {
  const writing = await openWriting(cell, id);
  if (!writing) return null;
  const takesPins = await pinsOpened(cell, id);
  const pins = pinsShown(cell, id).cards.map(({ id: pin, start, end, text }) => ({ id: pin, start, end, text }));
  return { writing, pins, takesPins };
}

/** A comment as its box is left. */
interface PhonePinTyped {
  /** Null for a new one. */
  readonly id: PinId | null;
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

/** Saved. Emptied, it is taken off. Done once the server has answered. */
export async function phonePinLeft(writing: HandInId, pin: PhonePinTyped, newId: PinId): Promise<void> {
  const { id, start, end, text } = pin;
  if (id && !text.trim()) pinRemoved(writing, id);
  else {
    if (id) pinEdited(writing, id);
    else pinBegun(writing, start, end, newId);
    pinTyped(writing, text);
    pinKept(writing, newId);
  }
  await pinsSaved();
}
