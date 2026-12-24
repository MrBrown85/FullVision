// The Dashboard's Inbox: the work waiting, in a stack for each assessment, and who it is from. Every count is
// shared/grader.ts's (GraderWork), so the stacks add up to To Grade.
import { kept } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import { clockOf } from './classClock.ts';
import type { AssessmentId, ClassId, PageId, StudentId } from './ids.ts';
import { toAssessmentId, toPageId, toStudentId } from './ids.ts';
import './layer.ts';
import { getStudents } from '../shared/data-roster.ts';
import { RecordingData } from '../shared/data-recordings.ts';
import {
  _studentWorkWindow,
  getAssessmentStudentWork,
  getGroupSubmissions,
  getStudentSubmission,
  getStudentWorkGroup,
} from '../shared/data-student-work.ts';
import { GraderQuiz } from '../shared/grader-quiz.ts';
import { GraderWork } from '../shared/grader.ts';
import { readAssessments } from './assessments.ts';
import { pieceOf } from './piece.ts';
import { everyone, readStudents } from './students.ts';
import { holdsGrades } from './waiting.ts';
import { stackOf } from './work.ts';

/** What a sheet shows: a page's picture, that it came on paper, a recording's sound, or plain lines. */
export interface WorkSheet {
  readonly kind: 'page' | 'paper' | 'recording' | 'none';
  readonly studentId: StudentId;
  readonly pageId: PageId | null;
}

interface QuizWaiting {
  /** Answers still to assess. With none, the levels wait to be confirmed. */
  readonly toAssess: number;
}

/** One assessment's work to grade. */
export interface WorkStack {
  readonly assessmentId: AssessmentId;
  readonly title: string;
  /** A pair or group once. */
  readonly toGrade: number;
  /** Who to grade, in the order their work was sent. */
  readonly studentIds: readonly StudentId[];
  readonly isLate: boolean;
  /** When a student last sent any of it, in milliseconds. 0 when none is a student's own sending. */
  readonly newest: number;
  /** When the oldest of it was sent. Null when that isn't known. */
  readonly since: number | null;
  /** The newest of it. */
  readonly top: WorkSheet;
  /** Minutes of listening. 0 for work that isn't recorded. */
  readonly minutes: number;
  readonly quiz: QuizWaiting | null;
}

/** Grades waiting to be returned. */
export interface ReturnPile {
  readonly assessmentId: AssessmentId;
  readonly title: string;
  readonly toReturn: number;
}

/** An assessment still taking work, and how many have sent none. */
export interface Taking {
  readonly assessmentId: AssessmentId;
  readonly title: string;
  readonly notIn: number;
  /** The day it was assigned and is due, YYYY-MM-DD, and the last day it takes work. '' for none. */
  readonly assigned: string;
  readonly due: string;
  readonly closes: string;
}

export interface Inbox {
  readonly stacks: readonly WorkStack[];
  readonly piles: readonly ReturnPile[];
  /** The one assigned last first. */
  readonly taking: readonly Taking[];
}

const sentAt = (sent: Fields): string => textOf(sent['sent_at']) || textOf(sent['created_at']);
const millisOf = (sent: Fields): number => Date.parse(sentAt(sent)) || 0;

const pagesOf = (sent: Fields): readonly Fields[] =>
  listOf(sent['files'])
    .map(fieldsOf)
    .filter(file => file['id'])
    .sort((a, b) => (numberOf(a['page']) ?? 0) - (numberOf(b['page']) ?? 0));

/** A recording of theirs, or of the group they are in. */
function isRecorded(classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): boolean {
  if (!RecordingData.settings(classId, assessmentId).takesRecording) return false;
  const group = listOf(fieldsOf(getStudentWorkGroup(classId, studentId, assessmentId))['members']).map(textOf);
  return [studentId, ...group].some(
    id => listOf(fieldsOf(RecordingData.of(classId, assessmentId, id))['parts']).length > 0,
  );
}

function sheetOf(classId: ClassId, assessmentId: AssessmentId, studentId: StudentId, sent: Fields): WorkSheet {
  const [page] = pagesOf(sent);
  const pageId = page ? toPageId(page['id']) : null;
  if (isRecorded(classId, assessmentId, studentId)) return { kind: 'recording', studentId, pageId: null };
  return { kind: pageId ? 'page' : sent['on_paper'] ? 'paper' : 'none', studentId, pageId };
}

const classList = (classId: ClassId): readonly string[] =>
  listOf(getStudents(classId)).map(student => textOf(fieldsOf(student)['id']));

function quizStack(classId: ClassId, assessmentId: AssessmentId, stack: ReturnType<typeof stackOf>, toGrade: number) {
  const quiz = GraderQuiz.work(classId, assessmentId);
  if (!quiz) return null;
  const { title, studentIds } = stack;
  return {
    assessmentId,
    title,
    toGrade,
    studentIds,
    isLate: false,
    minutes: 0,
    newest: Date.parse(quiz.at) || 0,
    since: Date.parse(quiz.from) || null,
    top: { kind: 'none', studentId: toStudentId(quiz.sids[0]), pageId: null },
    quiz: { toAssess: quiz.toAssess },
  } satisfies WorkStack;
}

function toStack(classId: ClassId, assessmentId: AssessmentId, toGrade: number): WorkStack {
  const stack = stackOf(classId, assessmentId, classList(classId));
  const quiz = quizStack(classId, assessmentId, stack, toGrade);
  if (quiz) return quiz;
  const sent = stack.studentIds
    .map(id => ({ id, sent: fieldsOf(getStudentSubmission(classId, id, assessmentId)) }))
    .filter(each => sentAt(each.sent) || each.sent['id'])
    .sort((a, b) => millisOf(b.sent) - millisOf(a.sent));
  const own = sent.filter(each => each.sent['sent_by'] === 'student').map(each => millisOf(each.sent));
  const sheets = sent.map(each => sheetOf(classId, assessmentId, each.id, each.sent));
  const top = sheets[0]?.kind === 'recording' ? sheets[0] : sheets.find(({ kind }) => kind !== 'none');
  const [first = toStudentId('none')] = stack.studentIds;
  return {
    assessmentId,
    title: stack.title,
    toGrade,
    studentIds: stack.studentIds,
    isLate: sent.some(each => Boolean(each.sent['is_late'])),
    newest: Math.max(0, ...own),
    since: Number.isFinite(stack.since) ? stack.since : null,
    top: top ?? { kind: 'none', studentId: first, pageId: null },
    minutes: top?.kind === 'recording' ? Math.round(numberOf(RecordingData.minutes(classId, assessmentId)) ?? 0) : 0,
    quiz: null,
  };
}

/** The newest first, each by its oldest work, then by title. A quiz never goes ahead of late work: many send one at once,
 * and it would push the late work out of sight. */
function inOrder(stacks: readonly WorkStack[]): readonly WorkStack[] {
  const late = Math.min(...stacks.filter(({ isLate }) => isLate).map(({ since }) => since ?? Infinity));
  const placeOf = ({ quiz, since }: WorkStack) => (quiz ? Math.min(since ?? 0, late) : (since ?? 0));
  return [...stacks].sort(
    (a, b) =>
      placeOf(b) - placeOf(a) || Number(a.quiz !== null) - Number(b.quiz !== null) || (a.title < b.title ? -1 : 1),
  );
}

function takingOf(classId: ClassId, id: string, notIn: number): readonly Taking[] {
  const piece = pieceOf(classId, toAssessmentId(id));
  if (!piece || !GraderWork.workOn(classId, piece)) return [];
  const { open, listed, closes_on: closes } = _studentWorkWindow(classId, piece, getAssessmentStudentWork(classId, id));
  if (!open || !listed) return [];
  const day = (value: unknown) => textOf(value).slice(0, 10);
  return [
    {
      assessmentId: toAssessmentId(id),
      title: textOf(piece['title']) || 'Untitled',
      notIn,
      assigned: day(piece['dateAssigned'] || piece['date']),
      due: day(piece['dueDate'] || piece['due_date']),
      closes: day(closes),
    },
  ];
}

export const readInbox = kept((classId: ClassId): Inbox => {
  const ids = everyone(classId).map(({ id }) => id);
  const pieces = GraderWork.classWorkCounts(classId, ids).pieces;
  const notIn = new Map(pieces.map(({ aid, notin }) => [aid, notin]));
  const isHeld = holdsGrades(classId);
  const titles = new Map(readAssessments(classId).map(({ id, title }) => [String(id), title]));
  return {
    stacks: inOrder(
      pieces.filter(({ tograde }) => tograde).map(({ aid, tograde }) => toStack(classId, toAssessmentId(aid), tograde)),
    ),
    piles: pieces
      .filter(({ toreturn }) => isHeld && toreturn)
      .map(({ aid, toreturn }) => ({
        assessmentId: toAssessmentId(aid),
        title: titles.get(aid) ?? 'Untitled',
        toReturn: toreturn,
      })),
    taking: readAssessments(classId)
      .filter(({ scoring }) => scoring !== 'dibels')
      .flatMap(({ id }) => takingOf(classId, id, notIn.get(id) ?? 0))
      .reverse()
      .sort((a, b) => b.assigned.localeCompare(a.assigned)),
  };
});

/** One piece of work in an open stack: a student's, or a pair's or group's. */
interface PieceIn {
  readonly studentId: StudentId;
  /** Whoever sent it first. */
  readonly members: readonly StudentId[];
  readonly sheet: WorkSheet;
  readonly pages: number;
  /** "Thu 1:05 pm", or "Nov 3, 1:05 pm" once it is six days old. '' when it isn't known. */
  readonly sent: string;
  readonly isLate: boolean;
}

export interface OpenStack {
  /** The oldest first. */
  readonly pieces: readonly PieceIn[];
  /** By last name. */
  readonly notIn: readonly StudentId[];
}

const SIX_DAYS = 6 * 86_400_000;

/** By the class's own clock. */
function whenWords(classId: ClassId, at: number, now: number): string {
  if (!at) return '';
  const { timeZone } = clockOf(classId).day.resolvedOptions();
  const words = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-US', { ...options, timeZone }).format(at);
  const time = words({ hour: 'numeric', minute: '2-digit' }).toLowerCase();
  return now - at > SIX_DAYS
    ? `${words({ month: 'short', day: 'numeric' })}, ${time}`
    : `${words({ weekday: 'short' })} ${time}`;
}

function pieceIn(classId: ClassId, assessmentId: AssessmentId, studentId: StudentId, waiting: ReadonlySet<string>) {
  const group = fieldsOf(getStudentWorkGroup(classId, studentId, assessmentId));
  const mates = group['separate']
    ? []
    : listOf(group['members'])
        .map(textOf)
        .filter(id => waiting.has(id));
  const members = mates.length ? mates : [studentId];
  const sent = listOf(getGroupSubmissions(classId, members[0] ?? studentId, assessmentId))
    .map(fieldsOf)
    .filter(each => members.includes(textOf(each['enrollment_id'])))
    .sort((a, b) => millisOf(a) - millisOf(b));
  const [first = {}] = sent;
  const sender = textOf(first['enrollment_id']) || studentId;
  return {
    studentId,
    members: [sender, ...members.filter(id => id !== sender)].map(toStudentId),
    sheet: sheetOf(classId, assessmentId, toStudentId(sender), first),
    pages: pagesOf(first).length,
    sent: whenWords(classId, millisOf(first), Date.now()),
    isLate: sent.some(each => Boolean(each['is_late'])),
  };
}

export const readOpenStack = kept((classId: ClassId, assessmentId: AssessmentId): OpenStack => {
  const { studentIds } = stackOf(classId, assessmentId, classList(classId));
  const waiting = new Set<string>(studentIds);
  const pieces: PieceIn[] = [];
  for (const id of studentIds)
    if (!pieces.some(({ members }) => members.includes(id))) pieces.push(pieceIn(classId, assessmentId, id, waiting));
  const { notin } = GraderWork.workCounts(classId, assessmentId, [...classList(classId)]).ids;
  const without = new Set(listOf(notin).map(textOf));
  return { pieces, notIn: readStudents(classId, 'lastName').flatMap(({ id }) => (without.has(id) ? [id] : [])) };
});
