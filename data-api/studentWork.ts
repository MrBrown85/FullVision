// What one student handed in on one piece of work: its pages, its writing, its note, and whether the class's list of work
// has come. A picture or a writing opens only for the student it belongs to, asked again once it arrives.
// A class's counts are work.ts's (To Grade), and its WorkLoad is about all that they are made of: work, questions, returns
// and quiz answers. This one is about the list of work alone, so a page shows as soon as that is here.
import { kept, noteChoice } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from './check.ts';
import { clockOf } from './classClock.ts';
import type { AssessmentId, ClassId, HandInId, PageId, StudentId } from './ids.ts';
import { toHandInId, toPageId, toStudentId } from './ids.ts';
import './layer.ts';
import { RecordingData } from '../shared/data-recordings.ts';
import { getRevisionRequest } from '../shared/data-revisions.ts';
import {
  _workCourseRow,
  _workOnServer,
  _workRead,
  getAssessmentStudentWork,
  getGroupSubmissions,
  getGroupWorkFiles,
  getStudentWorkGroup,
  openStudentWorkPage,
  refreshStudentWork,
} from '../shared/data-student-work.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { getReturnSettings } from '../shared/data-draft-returned.ts';
import { getStudentSubmission } from '../shared/data-student-work.ts';
import { _isUuid, formatShortDate } from '../shared/data-utilities.ts';
import { courseToday } from '../shared/data.ts';
import { GraderWork } from '../shared/grader.ts';
import './layer.ts';
import { WritingModel } from '../shared/writing-model.ts';
import { WritingWork } from '../shared/writing-work.ts';
import type { Cell } from './marks.ts';
import { pieceOf } from './piece.ts';
import type { KeptWorkFile, WorkLink } from './workFiles.ts';
import { keptIn, linksIn } from './workFiles.ts';

/** A photo, or a page of a file. */
interface WorkPage {
  readonly id: PageId;
  /** Its width over its height. Null when it isn't known. */
  readonly shape: number | null;
}

/** One student's typed writing, which openWriting opens. */
interface WorkWriting {
  readonly id: HandInId;
  readonly studentId: StudentId;
}

export interface HandIn {
  readonly how: 'paper' | 'teacher' | 'student';
  /** Work the whole group is graded on, whoever sent it. */
  readonly forGroup: boolean;
  /** Who sent it. For a group, whoever was first. */
  readonly senderId: StudentId;
  /** The second try, after a grade was returned. */
  readonly isRevision: boolean;
  /** "Oct 30" and "8:41 pm", where the class is. '' when it isn't known. */
  readonly day: string;
  readonly time: string;
  readonly isAfterDue: boolean;
  /** "2 photos", "Writing · 1 photo". '' for none of these. */
  readonly what: string;
  readonly pages: readonly WorkPage[];
  readonly writings: readonly WorkWriting[];
  readonly note: string;
  readonly noteBy: StudentId | null;
  /** Files read in an app of their own. */
  readonly files: readonly KeptWorkFile[];
  readonly links: readonly WorkLink[];
  /** It has a recording, which these don't show. */
  readonly hasOther: boolean;
}

/** ready: the class's list of work has come since the app was opened, so with nothing sent nothing was in by then. It stays
    ready when a later look for it fails, as in today's Grader. The list is not kept on the device: without the internet
    it may never come. */
export type StudentWorkLoad = 'ready' | 'reading' | 'failed';

export interface StudentWork {
  readonly load: StudentWorkLoad;
  /** The newest hand-in. */
  readonly sent: HandIn | null;
  /** Days past the due day, today. 0 when it isn't due yet, or has no due day. */
  readonly daysLate: number;
  /** "Oct 30", or ''. */
  readonly due: string;
  /** A recording or a link is in, which doesn't show here. With nothing sent, it is all there is. */
  readonly isOtherIn: boolean;
  /** Students may send one, so it may be in. */
  readonly takesOther: boolean;
  /** One hand-in is the whole group's. */
  readonly isTogether: boolean;
}

function loadOf(classId: ClassId): StudentWorkLoad {
  // A class the server doesn't have yet can have no work there.
  if (inDemoMode() || !_isUuid(classId)) return 'ready';
  if (!_workOnServer(classId)) return 'failed';
  const read = _workRead[classId];
  if (read?.at) return 'ready';
  return !read || read.running ? 'reading' : 'failed';
}

/** The list of work didn't come, so work may be in that no screen can show. */
export const didWorkFail = (classId: ClassId): boolean => loadOf(classId) === 'failed';

/** For a piece with no side for work: whether there is none, or a recording or a link is in all the same. unknown: the
    class's list isn't here. */
export function whatIsIn(cell: Cell): 'unknown' | 'nothing' | 'recording' {
  if (loadOf(cell.classId) !== 'ready') return 'unknown';
  return hasRecording(cell) ? 'recording' : 'nothing';
}

/** Asks the server for the class's work, however lately it was read. Done once it has answered, or hasn't: never fails. */
export async function lookAgain(classId: ClassId): Promise<void> {
  const asked: Promise<unknown> = refreshStudentWork(classId, { force: true });
  // The data layer says when work arrives, and not when it is asked for or fails to come.
  noteChoice();
  const come = () => noteChoice();
  await asked.then(come, come);
}

/** For the Grader, as it opens, and for Try Again. */
export function lookForHandIns(classId: ClassId): void {
  lookAgain(classId).then(undefined, noteChoice);
}

const isTogether = ({ classId, studentId, assessmentId }: Cell): boolean =>
  getStudentWorkGroup(classId, studentId, assessmentId) !== null;

/** Every hand-in the student is graded on: their own newest, or each group member's, the first sent first. */
function handInsOf(cell: Cell): readonly Fields[] {
  const { classId, studentId, assessmentId } = cell;
  if (!isTogether(cell)) {
    const own: unknown = getStudentSubmission(classId, studentId, assessmentId);
    return own ? [fieldsOf(own)] : [];
  }
  const sentAt = (one: Fields) => textOf(one['sent_at'] || one['created_at']);
  const sent = listOf(getGroupSubmissions(classId, studentId, assessmentId)).map(fieldsOf);
  return sent.sort((a, b) => (sentAt(a) < sentAt(b) ? -1 : 1));
}

/** Their pages, each with whose it is: a group's in the group's own order. */
function filesOf(cell: Cell): readonly Fields[] {
  const { classId, studentId, assessmentId } = cell;
  if (isTogether(cell)) return listOf(getGroupWorkFiles(classId, studentId, assessmentId)).map(fieldsOf);
  return handInsOf(cell).flatMap(one =>
    listOf(one['files']).map(file => ({ ...fieldsOf(file), enrollment_id: one['enrollment_id'] })),
  );
}

const hasWriting = (one: Fields): boolean => (numberOf(fieldsOf(one['writing'])['chars']) ?? 0) > 0;

function pageOf(file: Fields): WorkPage {
  const [width, height] = [numberOf(file['width']) ?? 0, numberOf(file['height']) ?? 0];
  return { id: toPageId(file['id']), shape: width > 0 && height > 0 ? width / height : null };
}

/** Their own, or any member's for a group. A link a student sends is kept as one, and stays once the piece takes none. */
function hasRecording({ classId, studentId, assessmentId }: Cell): boolean {
  const group = fieldsOf(getStudentWorkGroup(classId, studentId, assessmentId));
  return [studentId, ...listOf(group['members'])].some(id => {
    const status = fieldsOf(RecordingData.of(classId, assessmentId, textOf(id)))['status'];
    return oneOf(status, ['sent', 'returned', 'revise']) !== null;
  });
}

/** When the revision came in, if this hand-in is one. */
function revisedAt({ classId, studentId, assessmentId }: Cell, one: Fields): string {
  if (!GraderWork.revisionsOnInClass(classId)) return '';
  const asked = fieldsOf(getRevisionRequest(classId, studentId, assessmentId));
  const isIn = asked['revision_submission_id'] === one['id'] && !oneOf(asked['state'], ['open', 'cancelled']);
  return isIn ? textOf(asked['revision_sent_at'] || one['sent_at']) : '';
}

/** When it came, by the class's clock: a day to compare, and "8:41 pm". */
function whenAt(classId: ClassId, at: string) {
  const time = new Date(at);
  if (Number.isNaN(time.getTime())) return { day: '', time: '' };
  const clock = clockOf(classId);
  return { day: clock.day.format(time), time: clock.plainTime.format(time).toLowerCase() };
}

function wordsFor(parts: readonly Fields[], files: readonly Fields[]): string {
  const photos = files.length === 1 ? '1 photo' : `${files.length} photos`;
  const links = parts.flatMap(one => listOf(one['links'])).length;
  const words = textOf(WritingWork.words({ ...parts[0], files, parts }, photos, links));
  return words
    .split(' · ')
    .filter(word => word !== '0 photos')
    .join(' · ');
}

function handInOf(cell: Cell, dueDay: string): HandIn | null {
  const parts = handInsOf(cell);
  const first = parts[0];
  if (!first) return null;
  const files = filesOf(cell);
  const forGroup = isTogether(cell);
  const revised = forGroup ? '' : revisedAt(cell, first);
  const { day, time } = whenAt(cell.classId, revised || textOf(first['sent_at'] || first['created_at']));
  const noted = parts.find(one => one['note']);
  return {
    how: parts.every(one => one['on_paper']) ? 'paper' : first['sent_by'] === 'teacher' ? 'teacher' : 'student',
    forGroup,
    senderId: toStudentId(first['enrollment_id']),
    isRevision: revised !== '',
    day: day && textOf(formatShortDate(day)),
    time,
    isAfterDue: dueDay !== '' && day > dueDay,
    what: wordsFor(parts, files),
    pages: files.map(pageOf),
    writings: parts
      .filter(hasWriting)
      .map(one => ({ id: toHandInId(one['id']), studentId: toStudentId(one['enrollment_id']) })),
    note: textOf(noted?.['note']),
    noteBy: noted ? toStudentId(noted['enrollment_id']) : null,
    files: keptIn(parts),
    links: linksIn(parts),
    hasOther: hasRecording(cell),
  };
}

const DAY = 86_400_000;

/** Opened without the internet, a class doesn't say whether Send Work is on: it may be, where students have a page. */
const classMayTake = (classId: ClassId): boolean =>
  getReturnSettings(classId).student_page && _workCourseRow[classId]?.send_work !== false;

/** Null where the Grader shows no work: a reading benchmark, or a piece that takes none and has none in. Until the list
    has come nobody knows which pieces take work, so any may in a class that may take it. */
export const readStudentWork = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): StudentWork | null => {
    const piece = pieceOf(classId, assessmentId);
    const load = loadOf(classId);
    // No piece: it is a draft, which takes none until it is assigned.
    const canTake = piece !== null && piece['scoreMode'] !== 'dibels';
    const mayTake = load !== 'ready' && canTake && classMayTake(classId);
    if (!GraderWork.workShown(classId, piece) && !mayTake) return null;
    const dueDay = textOf(piece?.['dueDate'] || piece?.['due_date']).slice(0, 10);
    const takes = fieldsOf(getAssessmentStudentWork(classId, assessmentId));
    const past = dueDay ? Math.round((Date.parse(courseToday(classId)) - Date.parse(dueDay)) / DAY) : 0;
    const cell = { classId, studentId, assessmentId };
    return {
      load,
      sent: handInOf(cell, dueDay),
      daysLate: Math.max(0, past),
      due: dueDay && textOf(formatShortDate(dueDay)),
      isOtherIn: hasRecording(cell),
      takesOther: Boolean(takes['takes_recording']) || Boolean(takes['takes_link']),
      isTogether: isTogether(cell),
    };
  },
);

/** What the server calls a picture says whose it is: class/assessment/student/hand-in/page (migrations/2026111101).
    Demo Mode's own, and one still on its way up, say nothing. */
const isTheirs = (path: string, { classId, assessmentId }: Cell, studentId: unknown): boolean =>
  !path.includes('/') ||
  path.toLowerCase().startsWith(`${classId}/${assessmentId}/${textOf(studentId)}/`.toLowerCase());

const pathsOf = (file: Fields) => ({ path: textOf(file['path']), thumb_path: textOf(file['thumb_path']) });

/** The page, if it is among what this student is graded on now. */
function pageFor(cell: Cell, pageId: PageId): Fields | null {
  const file = filesOf(cell).find(({ id }) => id === pageId);
  if (!file) return null;
  return Object.values(pathsOf(file)).every(path => isTheirs(path, cell, file['enrollment_id'])) ? file : null;
}

const lettingGo = new Map<string, () => void>();

/** A page whole, or small, which comes sooner. */
export type PictureSize = 'page' | 'thumb';

/** An address to show a page's picture from, whole or small, until letGo. Null when it can't be had, or when by the time
    it comes it is no longer this student's. */
export async function openPicture(cell: Cell, pageId: PageId, size: PictureSize): Promise<string | null> {
  const file = pageFor(cell, pageId);
  const opened = file && (await openStudentWorkPage(cell.classId, pathsOf(file), size));
  if (!opened) return null;
  if (!pageFor(cell, pageId)) {
    opened.release();
    return null;
  }
  lettingGo.set(opened.url, () => opened.release());
  return opened.url;
}

/** Lets a picture out of memory. */
export function letGo(address: string): void {
  lettingGo.get(address)?.();
  lettingGo.delete(address);
}

/** Words that look the same all through. */
export interface WritingRun {
  readonly text: string;
  readonly isBold: boolean;
  readonly isItalic: boolean;
  readonly isUnderlined: boolean;
  /** Superscript or subscript. */
  readonly raised: 'sup' | 'sub' | 'none';
  readonly highlight: 'y' | 'g' | 'b' | 'p' | 'none';
  /** It was a link. It is never one to follow. */
  readonly isLink: boolean;
}

export interface WritingLine {
  /** How far in it is, in a list: 0 for the outside. */
  readonly depth: number;
  readonly runs: readonly WritingRun[];
}

export interface WritingBlock {
  readonly kind: 'p' | 'h1' | 'h2' | 'ul' | 'ol' | 'table';
  /** One for a paragraph or a heading, and each item of a list. */
  readonly lines: readonly WritingLine[];
  /** A table's rows, each a list of cells. */
  readonly rows: readonly (readonly WritingLine[])[];
}

function runOf(value: unknown): WritingRun {
  const run = fieldsOf(value);
  return {
    text: textOf(run['x']),
    isBold: Boolean(run['b']),
    isItalic: Boolean(run['i']),
    isUnderlined: Boolean(run['u']),
    raised: run['sup'] ? 'sup' : run['sub'] ? 'sub' : 'none',
    highlight: oneOf(run['h'], ['y', 'g', 'b', 'p']) ?? 'none',
    isLink: Boolean(run['a']),
  };
}

function lineOf(value: unknown): WritingLine {
  const line = fieldsOf(value);
  return { depth: numberOf(line['lvl']) ?? 0, runs: listOf(line['c']).map(runOf) };
}

function blockOf(value: unknown): WritingBlock {
  const block = fieldsOf(value);
  const kind = oneOf(block['t'], ['h1', 'h2', 'ul', 'ol', 'table']) ?? 'p';
  const isList = kind === 'ul' || kind === 'ol';
  return {
    kind,
    lines: kind === 'table' ? [] : (isList ? listOf(block['items']) : [block]).map(lineOf),
    rows: kind === 'table' ? listOf(block['rows']).map(row => listOf(row).map(lineOf)) : [],
  };
}

const writingFor = (cell: Cell, id: HandInId): Fields | null =>
  handInsOf(cell).find(one => one['id'] === id && hasWriting(one)) ?? null;

/** The one kind there is so far (shared/writing-model.ts). */
const isWriting = (body: unknown): body is Parameters<typeof WritingModel.isEmpty>[0] =>
  fieldsOf(body)['v'] === 1 && Array.isArray(fieldsOf(body)['blocks']);

/** A student's whole writing. Null when it can't be had, or when by the time it comes it is no longer this student's. */
export async function openWriting(cell: Cell, id: HandInId): Promise<readonly WritingBlock[] | null> {
  const one = writingFor(cell, id);
  const opened: unknown = one && (await WritingWork.load(cell.classId, one));
  const body = fieldsOf(opened)['body'];
  // The list says it has words: with none it hasn't come whole.
  if (!isWriting(body) || WritingModel.isEmpty(body) || !writingFor(cell, id)) return null;
  return body.blocks.map(blockOf);
}
