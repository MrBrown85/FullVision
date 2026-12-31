// The student's own work beside the grading: what came in, its pages and writing, and what is said when there is nothing
// to show. Work that hasn't come is never called Not In.
import type { HandInId, PageId, StudentId } from '../../../data-api/ids.ts';
import type { Cell, Mark } from '../../../data-api/marks.ts';
import { readAssessment } from '../../../data-api/assessments.ts';
import { readGradeUnits } from '../../../data-api/groups.ts';
import { readReturnLists } from '../../../data-api/returns.ts';
import type { PaperLevel } from '../../../data-api/handIn.ts';
import type { Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { HandIn, StudentWork, StudentWorkLoad } from '../../../data-api/studentWork.ts';
import { readStudentWork } from '../../../data-api/studentWork.ts';
import type { KeptWorkFile, WorkLink } from '../../../data-api/workFiles.ts';
import { LABELS } from './labels.ts';
import type { Recording } from '../../../data-api/recordings.ts';
import type { MarkUpShown } from './markUp.ts';
import type { GraderPlace } from './queue.ts';
import { recordingLine } from './recording.ts';
import { stepsShown } from './show.ts';

/** What came in, on the bar. */
interface HandInChip {
  /** "Handed In Oct 30". */
  readonly words: string;
  /** The whole of it: "Handed In Oct 30, 8:41 pm · 2 photos". */
  readonly line: string;
}

interface ShownPage {
  readonly id: PageId;
  /** "Page 1 of 2". */
  readonly name: string;
  /** Its width over its height, for its place on the page before it comes. */
  readonly shape: number;
}

interface ShownWriting {
  readonly id: HandInId;
  /** "Ana Avila’s Writing", where two or more of a group wrote. '' for the only one. */
  readonly by: string;
}

interface WorkNote {
  readonly title: string;
  readonly text: string;
}

/** A card for a file read in its own app. */
interface WorkFile extends KeptWorkFile {
  /** "It can’t be marked up in FullVision. Download it to read it in Pages." */
  readonly line: string;
}

/** With nothing in: Add Work, and a level for every empty row of work graded from paper. */
interface AddWork {
  /** "Add Work for Dee". */
  readonly title: string;
  /** "Set Dee To". '' where there are no levels to set. */
  readonly setTo: string;
  readonly levels: readonly PaperLevel[];
}

/** One of a group where each hands in their own. */
interface WhoseWork {
  readonly studentId: StudentId;
  readonly name: string;
}

/** Someone with a page that is exactly one of these. */
interface SamePhoto {
  readonly studentId: StudentId;
  /** "Same Photo as Mia K." */
  readonly words: string;
  readonly tip: string;
}

/** New and First: which try's work shows. */
interface WorkVersion {
  readonly isFirst: boolean;
  /** "First · Oct 30". */
  readonly name: string;
}

export interface GraderWorkSide {
  /** reading, failed: the class's work isn't here, and `said` says so over whatever is. */
  readonly load: StudentWorkLoad;
  /** Theirs is in, whatever of it shows here. */
  readonly isIn: boolean;
  /** Null while it isn't known. */
  readonly chip: HandInChip | null;
  /** "Late", or "7 Days Late". '' for neither. */
  readonly late: string;
  /** Over the pages, or in place of them. '' for nothing. */
  readonly said: string;
  readonly offersAgain: boolean;
  readonly writings: readonly ShownWriting[];
  readonly pages: readonly ShownPage[];
  readonly note: WorkNote | null;
  readonly files: readonly WorkFile[];
  readonly links: readonly WorkLink[];
  readonly add: AddWork | null;
  /** The one that shows is `isFirst`'s, which is only to look at. Empty with one version. */
  readonly versions: readonly WorkVersion[];
  readonly isFirst: boolean;
  /** Under the pages, the writing and a file, where there are some. */
  readonly recording: Recording | null;
  /** Null where the pages take no marks: none is in, the first try is only to look at, or the class keeps none. */
  readonly markUp: MarkUpShown | null;
  /** The writing takes comments pinned to it. */
  readonly takesPins: boolean;
  /** Whose can be shown. Empty for the only one. */
  readonly whose: readonly WhoseWork[];
  readonly samePhotos: readonly SamePhoto[];
}

/** A sheet of paper, for a page of no known size. */
const LETTER = 8.5 / 11;

const firstLetter = (words: string): string => words.trim().charAt(0);
const shortNameOf = (student: Student | undefined): string =>
  student ? [student.shortName, student.lastName && `${firstLetter(student.lastName)}.`].filter(Boolean).join(' ') : '';

interface Whose {
  readonly students: readonly Student[];
  /** One grade for several students. */
  readonly isInGroup: boolean;
  /** A group where each hands in their own: this is one member's, and another has work in too. */
  readonly areOthersIn: boolean;
  /** Another of the group has sent its one hand-in: this student is Not In, and not late with it. */
  readonly isSentByOther?: boolean;
  /** The group's members, there. */
  readonly each: readonly StudentId[];
  /** Null where the class keeps no marks. */
  readonly markUp: MarkUpShown | null;
  readonly recording: Recording | null;
  /** The first try's own. */
  readonly firstRecording?: Recording | null;
  /** What Add Work calls them: "Dee", or "Group 1". */
  readonly addFor: string;
  readonly paperLevels: readonly PaperLevel[];
  readonly samePhotos: readonly StudentId[];
}

const find = ({ students }: Whose, id: StudentId | null): Student | undefined => students.find(one => one.id === id);
const joined = (parts: readonly string[], by: string): string => parts.filter(Boolean).join(by);

function chipIn(sent: HandIn, whose: Whose): HandInChip {
  const when = joined([sent.day, sent.time], ', ');
  if (sent.isRevision) {
    const count = sent.pages.length;
    const pages = `${count} new ${count === 1 ? 'page' : 'pages'}`;
    return { words: joined(['Revised', sent.day], ' '), line: joined([joined(['Revised', when], ' '), pages], ' · ') };
  }
  if (sent.how === 'paper') return { words: 'Handed In on Paper', line: 'Handed In on Paper' };
  const byTeacher = sent.how === 'teacher';
  if (sent.forGroup) {
    const sender = shortNameOf(find(whose, sent.senderId));
    const who = byTeacher ? 'Added by you' : joined(['Sent', sender && `by ${sender}`], ' ');
    return {
      words: joined([byTeacher ? 'Added by You' : who, sent.day], ' '),
      line: joined([joined([`${who} for the group`, sent.day], ', '), sent.what], ' · '),
    };
  }
  // One member's own, and the bar names only the group.
  if (whose.isInGroup && !byTeacher) {
    const who = joined(['Sent', shortNameOf(find(whose, sent.senderId))], ' by ');
    return { words: joined([who, sent.day], ' '), line: joined([joined([who, when], ', '), sent.what], ' · ') };
  }
  return {
    words: joined([byTeacher ? 'Added by You' : LABELS.handedIn, sent.day], ' '),
    line: joined([joined([byTeacher ? 'Added by you' : 'Handed In', when], ' '), sent.what], ' · '),
  };
}

const daysLate = (days: number, one: string, more: string): string =>
  days > 0 ? `${days} ${days === 1 ? one : more}` : '';

/** With nothing in. Null when it may only be that it isn't here, or when the line says another of the group has work in:
    the bar names the group, and this is one member's. */
function chipOut(
  work: StudentWork,
  status: Mark['status'],
  { areOthersIn, isSentByOther = false }: Whose,
): HandInChip | null {
  if (areOthersIn && !isSentByOther && work.load === 'ready') return null;
  if (status === 'excused') return { words: LABELS.excused, line: LABELS.excused };
  if (status !== 'missing' && work.load !== 'ready') return null;
  const words = status === 'missing' ? LABELS.missing : LABELS.notIn;
  const due = isSentByOther ? '' : daysLate(work.daysLate, 'day late', 'days late') || (work.due && `Due ${work.due}`);
  return { words, line: joined([words, due], ' · ') };
}

/** What came in. A recording is never Not In: its line says how long it is. */
function chipOf(work: StudentWork, status: Mark['status'], whose: Whose): HandInChip | null {
  const { recording } = whose;
  if (!recording) return work.sent ? chipIn(work.sent, whose) : chipOut(work, status, whose);
  const words = work.sent ? chipIn(work.sent, whose).words : joined([LABELS.handedIn, recording.day], ' ');
  return { words, line: joined([recordingLine(recording), work.sent?.what ?? '', words], ' · ') };
}

function lateOf({ sent, daysLate: days }: StudentWork, chip: HandInChip | null, status: Mark['status']): string {
  if (sent) return !sent.isRevision && (status === 'late' || sent.isAfterDue) ? LABELS.late : '';
  return chip && status !== 'excused' ? daysLate(days, 'Day Late', 'Days Late') : '';
}

function saidOf({ load, sent, hasRecording, takesRecording }: StudentWork): string {
  if (load === 'failed') return LABELS.workFailed;
  if (load === 'reading') return LABELS.workOpening;
  if (!sent || hasRecording) return '';
  if (sent.pages.length || sent.writings.length || sent.files.length || sent.links.length) return '';
  // It says it has something, and a recording comes by itself: that hasn’t.
  return takesRecording && sent.how !== 'paper' ? LABELS.workFailed : LABELS.onPaper;
}

/** Null when it may only be that the work isn't here. */
function addOf({ load, sent, hasRecording }: StudentWork, { addFor, paperLevels: levels }: Whose): AddWork | null {
  if (load !== 'ready' || sent || hasRecording) return null;
  return { title: `Add Work for ${addFor}`, setTo: levels.length ? `Set ${addFor} To` : '', levels };
}

const sameOf = (whose: Whose): readonly SamePhoto[] =>
  whose.samePhotos.flatMap(id => {
    const student = find(whose, id);
    if (!student) return [];
    const tip = `A page of this work is the same photo, byte for byte, as one of ${student.name}’s.`;
    return [{ studentId: id, words: `Same Photo as ${shortNameOf(student)}`, tip }];
  });

function noteOf(sent: HandIn, whose: Whose): WorkNote | null {
  if (!sent.note) return null;
  const by = find(whose, sent.noteBy)?.shortName ?? (sent.forGroup ? 'The group' : LABELS.aStudent);
  return { title: `${by}’s Note, Sent ${sent.forGroup ? 'for the Group' : 'With the Work'}`, text: sent.note };
}

const versionsOf = (first: HandIn, sent: HandIn): readonly WorkVersion[] => [
  { isFirst: false, name: joined(['New', sent.day], ' · ') },
  { isFirst: true, name: joined(['First', first.day], ' · ') },
];

/** What of a hand-in shows. */
const contentsOf = (sent: HandIn | null, whose: Whose) => ({
  writings: (sent?.writings ?? []).map(({ id, studentId }, _at, all) => ({
    id,
    by: all.length > 1 ? `${find(whose, studentId)?.name ?? LABELS.aStudent}’s Writing` : '',
  })),
  pages: (sent?.pages ?? []).map(({ id, shape }, at, all) => ({
    id,
    name: `Page ${at + 1} of ${all.length}`,
    shape: shape ?? LETTER,
  })),
  files: (sent?.files ?? []).map(file => ({
    ...file,
    line: `It can’t be marked up in FullVision. Download it to read it in ${file.app}.`,
  })),
  links: sent?.links ?? [],
});

/** The work's side of the Grader. `isFirst`: the first try's, while a second is in. */
export function workSideOf(work: StudentWork, status: Mark['status'], whose: Whose, isFirst = false): GraderWorkSide {
  const { load, sent, first } = work;
  const { recording } = whose;
  const chip = chipOf(work, status, whose);
  const shown = isFirst && first ? first : sent;
  const isShownFirst = shown !== null && shown === first;
  const said = isShownFirst ? '' : saidOf(work);
  return {
    load,
    isIn: sent !== null || recording !== null,
    chip,
    late: !sent && (whose.isSentByOther || recording) ? '' : lateOf(work, chip, status),
    said,
    offersAgain: load === 'failed' || said === LABELS.workFailed,
    ...contentsOf(shown, whose),
    // A revision's note is on its card, over the grading.
    note: shown && !shown.isRevision ? noteOf(shown, whose) : null,
    add: addOf(work, whose),
    versions: sent && first ? versionsOf(first, sent) : [],
    isFirst: isShownFirst,
    recording: isShownFirst ? (whose.firstRecording ?? null) : recording,
    markUp: shown?.pages.length && shown !== first ? whose.markUp : null,
    takesPins: Boolean(shown?.writings.length) && shown !== first && whose.markUp !== null,
    whose: whose.each.map(id => ({ studentId: id, name: find(whose, id)?.shortName ?? '' })),
    samePhotos: sameOf(whose),
  };
}

/** Whether a recording or a link has the pane to itself: nothing was handed in with it, and there is no other try to choose
    but by its own First Time. */
export const isAlone = ({ recording, pages, writings, files, links, versions }: GraderWorkSide): boolean =>
  recording !== null &&
  pages.length + writings.length + files.length + links.length === 0 &&
  (!versions.length || recording.first !== null);

/** A page of someone's work: enough to open its picture. */
export interface NearPage {
  readonly cell: Cell;
  readonly id: PageId;
}

const NEAR = { readAssessment, readGradeUnits, readReturnLists, readStudents, readStudentWork };

/** The pages of whoever ‹ and › open, to fetch before they are asked for. */
export function nearPages(place: GraderPlace, door: typeof NEAR = NEAR): readonly NearPage[] {
  const { classId } = place;
  return stepsShown(place, door).flatMap(({ studentId, piece }) => {
    if (!studentId) return [];
    const assessmentId = piece ?? place.assessmentId;
    const pages = door.readStudentWork(classId, studentId, assessmentId)?.sent?.pages ?? [];
    return pages.map(({ id }) => ({ cell: { classId, assessmentId, studentId }, id }));
  });
}
