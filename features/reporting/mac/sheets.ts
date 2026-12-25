// The panels and sheets of Write Comments, for the Mac.
import type { ClassObservation } from '../../../data-api/classObservations.ts';
import { coverOf } from '../../../data-api/classObservations.ts';
import { readCourseName } from '../../../data-api/commentFacts.ts';
import type { CommentPlace } from '../../../data-api/commentSaved.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { ObservationType } from '../../../data-api/observations.ts';
import { answerReview, countOwn, dropOwn, endReview, keepOwn, readReview } from '../../../data-api/ownSentences.ts';
import { readReportRoster } from '../../../data-api/reportRoster.ts';
import type { BankAsk, BankSentenceShown, BankPart } from '../model/bank.ts';
import { foundElsewhere, PARTS, putFromBank, readBank, takeFromBank, whereItGoes } from '../model/bank.ts';
import { pickForStudent } from '../model/classLines.ts';
import {
  addToPart,
  allApproved,
  allName,
  areMarked,
  blanksOf,
  fitsName,
  fromComment,
  leftOffReport,
  leftOutHead,
  leftOutWhy,
  noNotesFor,
  notesSoFar,
  noteDay,
  nothingIn,
  nowhereIn,
  onReport,
  pickBy,
  putTip,
  showingOf,
  takeOutTip,
  tallyOf,
  usedInClass,
} from '../model/composed.ts';
import type { Month } from '../model/deadline.ts';
import { dayNamed, deadlineDays, deadlineOf, monthShown } from '../model/deadline.ts';
import { readDesk } from '../model/desk.ts';
import { LABELS } from '../model/labels.ts';
import type { SideBySide } from '../model/notes.ts';
import { bothComments, twinOf } from '../model/notes.ts';
import type { OwnDraft } from '../model/own.ts';
import { beginOnSheet, beginOwn, isBound, ownCases, ownParts, readOwn, whyRefused } from '../model/own.ts';
import type { CommentNoteFilter, SkillsPanel, TypeCount } from '../model/panels.ts';
import { countTypes, notesOf, notesPanel, skillsPanel, typeName } from '../model/panels.ts';
import { isReviewReady, SHOWN } from '../model/review.ts';
import type { Source } from '../model/sources.ts';
import { printedSources, screenSources } from '../model/sources.ts';
import type { PressSaid } from './said.ts';
import { said } from './said.ts';

export const readSkills = (place: CommentPlace): SkillsPanel | null => {
  const desk = readDesk(place);
  return desk && skillsPanel(desk);
};

// The observations.

interface NoteDrawn {
  readonly id: string;
  /** What Show names it by. */
  readonly key: string;
  readonly type: ObservationType | null;
  readonly typeName: string;
  readonly day: string;
  /** The work and the tags it is about. */
  readonly about: readonly string[];
  readonly isPrivate: boolean;
  readonly isCovered: boolean;
  /** '' while it is covered. */
  readonly text: string;
  /** The last report ended before this one: "Term 1 report · Nov 12". */
  readonly reportLine: string;
}

interface NoteMonthDrawn {
  readonly id: string;
  readonly name: string;
  readonly count: string;
  readonly notes: readonly NoteDrawn[];
}

interface NotesDrawn {
  readonly counts: readonly TypeCount[];
  /** "6 so far this year · newest first" */
  readonly about: string;
  /** "Showing 1 of 6", '' for all of them. */
  readonly showing: string;
  readonly months: readonly NoteMonthDrawn[];
  /** The newest three, for the box. */
  readonly recent: readonly NoteDrawn[];
  readonly none: string;
  readonly viewAll: string;
}

const RECENT = 3;

function noteDrawn(note: ClassObservation, uncovered: ReadonlySet<string>, reportLine = ''): NoteDrawn {
  const { key, isCovered, text } = coverOf(note, uncovered);
  return {
    id: note.id,
    key,
    type: note.type,
    typeName: typeName(note.type),
    day: noteDay(note.day),
    about: [note.work ?? '', ...note.tags.map(({ name }) => name)].filter(Boolean),
    isPrivate: isCovered || uncovered.has(key),
    isCovered,
    text,
    reportLine,
  };
}

/** `uncovered`: the private ones showing, by key. */
export function readNotes(
  place: CommentPlace,
  studentName: string,
  filter: CommentNoteFilter,
  search: string,
  uncovered: readonly string[],
): NotesDrawn | null {
  const desk = readDesk(place);
  if (!desk) return null;
  const all = notesOf(desk);
  const open = new Set(uncovered);
  const panel = notesPanel(desk, filter, search);
  const isNarrowed = filter !== 'all' || search.trim() !== '';
  return {
    counts: countTypes(all),
    about: notesSoFar(all.length),
    showing: isNarrowed ? showingOf(panel.shown, panel.all) : '',
    months: panel.months.map(({ id, name, count, notes }) => ({
      id,
      name,
      count,
      notes: notes.map(note =>
        noteDrawn(note, open, panel.reportLine?.before === note.id ? panel.reportLine.words : ''),
      ),
    })),
    recent: all.slice(0, RECENT).map(note => noteDrawn(note, open)),
    none: all.length ? '' : noNotesFor(studentName, desk),
    viewAll: `${LABELS.viewAll} ${all.length}`,
  };
}

// The calendar.

interface DeadlineMonth {
  readonly month: Month;
  readonly picked: string;
  readonly note: string;
}

/** `month`: '' for the one the day picked is in, or the first there is. */
export function readDeadlineMonth(place: CommentPlace, month: string): DeadlineMonth | null {
  const desk = readDesk(place);
  if (!desk) return null;
  const { first, last } = deadlineDays(place.classId);
  const picked = deadlineOf(desk);
  return {
    month: monthShown(place.classId, month || (picked || first).slice(0, 7)),
    picked,
    note: pickBy(dayNamed(last)),
  };
}

/** "January 26", '' for none. */
export function readDeadline(place: CommentPlace): string {
  const desk = readDesk(place);
  const picked = desk ? deadlineOf(desk) : '';
  return picked && dayNamed(picked);
}

// Where This Information Comes From, and Both Comments.

interface SourcesDrawn {
  readonly screen: readonly Source[];
  readonly onReport: string;
  readonly printed: readonly Source[];
  readonly leftOff: string;
}

export function readSources(place: CommentPlace, report: string): SourcesDrawn | null {
  const desk = readDesk(place);
  if (!desk) return null;
  const { parts, leftOff } = printedSources(desk);
  return {
    screen: screenSources(desk),
    onReport: onReport(readCourseName(place.classId), report),
    printed: parts,
    leftOff: leftOff && leftOffReport(leftOff),
  };
}

interface BothDrawn {
  readonly words: string;
  readonly sides: readonly SideBySide[];
}

export function readBoth(place: CommentPlace): BothDrawn | null {
  const desk = readDesk(place);
  const twin = desk && twinOf(desk);
  return desk && twin && { words: areMarked(twin), sides: bothComments(desk, twin) };
}

// The Comment Bank.

interface BankPartNamed {
  readonly id: BankPart;
  readonly name: string;
  /** "Add to Strength" */
  readonly addName: string;
}

export const readBankParts = (): readonly BankPartNamed[] =>
  PARTS.map(({ id, name }) => ({ id, name, addName: addToPart(id) }));

interface FoundIn {
  readonly part: BankPart;
  readonly name: string;
  readonly count: number;
}

interface BankLineDrawn {
  readonly line: BankSentenceShown;
  readonly usedIn: string;
  readonly putTip: string;
}

interface BankCaseDrawn {
  readonly id: string;
  readonly name: string;
  readonly isOwn: boolean;
  readonly lines: readonly BankLineDrawn[];
}

interface BankDrawn {
  /** "Goes at the end of the comment.", '' for each's usual place. */
  readonly goes: string;
  readonly fits: string;
  readonly all: string;
  readonly cases: readonly BankCaseDrawn[];
  readonly takeOutTip: string;
  /** The case a new sentence starts under. */
  readonly firstCase: string;
  readonly nothing: string;
  readonly elsewhere: readonly FoundIn[];
  /** No part has a match. '' when one does. */
  readonly nowhere: string;
}

/** `gap`: -1 for each sentence's usual place. */
export function readBankSheet(place: CommentPlace, name: string, wanted: BankAsk, gap: number): BankDrawn | null {
  const desk = readDesk(place);
  if (!desk) return null;
  const course = readCourseName(place.classId);
  const { cases, fit, all } = readBank(desk, wanted, course);
  const isSearch = wanted.search.trim() !== '';
  const elsewhere = !cases.length && isSearch ? foundElsewhere(desk, wanted) : [];
  return {
    goes: gap < 0 ? '' : whereItGoes(desk.rows, gap),
    fits: fitsName(name, fit),
    all: allName(all),
    cases: cases.map(({ id, name: called, isOwn, lines }) => ({
      id,
      name: called,
      isOwn,
      lines: lines.map(line => ({ line, usedIn: usedInClass(line.uses), putTip: putTip(name, line.fits) })),
    })),
    takeOutTip: takeOutTip(name),
    firstCase: cases[0]?.id ?? '',
    nothing: cases.length ? '' : nothingIn(wanted, name, course),
    elsewhere,
    nowhere: !cases.length && isSearch && !elsewhere.length ? nowhereIn(wanted.search) : '',
  };
}

export function bankPut(place: CommentPlace, part: BankPart, line: BankSentenceShown, gap: number): PressSaid | null {
  const desk = readDesk(place);
  if (!desk) return null;
  if (part !== 'support') return said({ added: putFromBank(desk, line, gap < 0 ? null : gap) });
  pickForStudent(desk, 'support', line.id);
  return null;
}

export function bankTakenOut(place: CommentPlace, part: BankPart, line: BankSentenceShown): PressSaid | null {
  const desk = readDesk(place);
  return desk && said(takeFromBank(desk, line, part));
}

export function ownDropped(id: string): PressSaid | null {
  const dropped = dropOwn(id);
  return dropped && said({ words: LABELS.deletedOwn, undo: dropped.undo, end: dropped.end });
}

// A sentence for My Bank.

interface CaseNamed {
  readonly id: string;
  readonly name: string;
}

interface OwnShown {
  readonly savedAs: string;
  readonly offered: string;
  /** Why it can't be kept, or what to look at. */
  readonly advice: readonly string[];
  readonly canKeep: boolean;
  /** It has a case of its own, so nothing is asked of where it belongs. */
  readonly isBound: boolean;
  readonly refused: string;
  readonly cases: readonly CaseNamed[];
}

export const readOwnParts = (): readonly CaseNamed[] => ownParts().map(({ id, name }) => ({ id, name }));

/** One of the comment's, by its place. */
export function ownBegun(place: CommentPlace, at: number): OwnDraft | null {
  const desk = readDesk(place);
  return desk && beginOwn(desk, at);
}
/** A new one, on the Comment Bank's sheet. */
export function ownBegunOnSheet(place: CommentPlace, part: BankPart, firstCase: string): OwnDraft | null {
  const desk = readDesk(place);
  return desk && beginOnSheet(desk, part, firstCase);
}

export function readOwnDraft(place: CommentPlace, draft: OwnDraft): OwnShown | null {
  const desk = readDesk(place);
  if (!desk) return null;
  const own = readOwn(desk, draft);
  const isOwnCase = isBound(desk, draft);
  return {
    savedAs: own.template ? own.savedAs : '',
    offered: own.template ? own.offered : '',
    advice: own.refused ? [own.refused] : own.advice,
    canKeep: own.template !== null && !own.refused,
    isBound: isOwnCase,
    refused: draft.refused ? whyRefused(draft.refused) : '',
    cases: isOwnCase ? [] : ownCases(desk, draft.part, draft.at === null).map(({ id, name }) => ({ id, name })),
  };
}

/** The sentence's id in the bank, '' when it can't be kept. */
export function ownKept(place: CommentPlace, draft: OwnDraft): string {
  const desk = readDesk(place);
  const own = desk && readOwn(desk, draft);
  return own?.template && !own.refused ? keepOwn(own.template) : '';
}

// Suggested for Your Bank.

interface SuggestionDrawn {
  readonly key: string;
  readonly from: string;
  readonly text: string;
  readonly blanks: string;
  readonly offered: string;
}

interface ReviewDrawn {
  readonly about: string;
  readonly shown: readonly SuggestionDrawn[];
  readonly leftOutHead: string;
  readonly leftOut: readonly string[];
  readonly tally: string;
}

const orderIn = (classId: ClassId, report: number) => readReportRoster(classId, report).map(({ id }) => id);

/** Whether it opens as the teacher comes back to a class whose comments are all approved. */
export const readOffersReview = (classId: ClassId, report: number): boolean =>
  isReviewReady(classId, report, readReportRoster(classId, report), false);

export function readReviewSheet(classId: ClassId, report: number): ReviewDrawn {
  const order = orderIn(classId, report);
  const { waiting, leftOut } = readReview({ classId, report }, order);
  const shown = waiting.slice(0, SHOWN);
  return {
    about: allApproved(readCourseName(classId), order.length),
    shown: shown.map(({ key, from, text, blanks, offered }) => ({
      key,
      from: fromComment(from),
      text,
      offered,
      blanks: blanksOf(blanks),
    })),
    leftOutHead: leftOut.length ? leftOutHead(leftOut.length) : '',
    leftOut: leftOut.map(({ text, reason }) => leftOutWhy(text, reason)),
    tally: tallyOf(shown.length, waiting.length, countOwn()),
  };
}

export const reviewAnswered = (classId: ClassId, report: number, key: string, isKept: boolean): void =>
  answerReview({ classId, report }, orderIn(classId, report), key, isKept ? 'kept' : 'skipped');

/** `isDone`: never again for this report. Otherwise it comes back later. */
export const reviewEnded = (classId: ClassId, report: number, isDone: boolean): void =>
  endReview({ classId, report }, isDone ? 'done' : 'later');
