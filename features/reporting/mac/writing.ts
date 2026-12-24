// One student's comment and its boxes in one answer, as the Mac draws them (web/WritingPage.tsx).
import type { CommentPlace } from '../../../data-api/commentSaved.ts';
import { readAttendance } from '../../../data-api/commentSaved.ts';
import type { OwedWork } from '../../../data-api/commentFacts.ts';
import { readFactsState, readHeadGrade, readOwedWork } from '../../../data-api/commentFacts.ts';
import { readEngineState } from '../../../data-api/commentEngine.ts';
import { readReports } from '../../../data-api/reportComments.ts';
import { attendanceNote } from '../model/attendance.ts';
import type { PartId } from '../model/bank.ts';
import { countFitting, partOfBox } from '../model/bank.ts';
import type { BasisSwitch, RequiredPart } from '../model/basis.ts';
import { basisSwitch } from '../model/basis.ts';
import { boxView, FEW_PIECES, isFound, settledFact } from '../model/boxes.ts';
import { changeNote } from '../model/changeNote.ts';
import type { Change } from '../model/checks.ts';
import { readChecked, stopsApproval } from '../model/checks.ts';
import {
  alikeTip,
  alikeWords,
  allPieces,
  allSentences,
  allSkills,
  areInComment,
  gradeNow,
  isAfterPronouns,
  lengthOf,
  noMarksFor,
  nowTrueOf,
  ratedSoFar,
  rateItAs,
  whyChanged,
} from '../model/composed.ts';
import type { Desk } from '../model/desk.ts';
import { readDesk } from '../model/desk.ts';
import type { NothingToRead } from '../model/empty.ts';
import { waitingFor } from '../model/empty.ts';
import type { FactChip, Fact } from '../model/facts.ts';
import { hasNoMarks } from '../model/generate.ts';
import { ratingWord } from '../model/habits.ts';
import { LABELS } from '../model/labels.ts';
import type { Line, Sheet } from '../model/lines.ts';
import { gapsIn, sheetOf } from '../model/lines.ts';
import { habitNote, twinOf } from '../model/notes.ts';
import type { BoxKey } from '../model/parts.ts';
import { BOXES } from '../model/parts.ts';
import type { SayThis } from '../model/say.ts';
import { sentenceFor } from '../model/say.ts';
import type { ClassLineDrawn } from './classLine.ts';
import { classLineOf } from './classLine.ts';

/** What a sentence says, and what is true now. */
interface ChangeDrawn {
  /** Handed back with the press. */
  readonly change: Change;
  readonly now: string;
  readonly isGrade: boolean;
  readonly note: string;
}

interface LineDrawn {
  readonly at: number;
  readonly key: string;
  readonly text: string;
  readonly isYours: boolean;
  readonly isInMyBank: boolean;
  readonly isEarlier: boolean;
  readonly isInLastReport: boolean;
  /** Changed for the class, and not here. */
  readonly isClassLine: boolean;
  readonly hasOtherWays: boolean;
  readonly hasOldPronouns: boolean;
  readonly change: ChangeDrawn | null;
  readonly isAdded: boolean;
  readonly up: number | null;
  readonly down: number | null;
}

interface HabitDrawn {
  readonly key: string;
  readonly rating: number;
  readonly word: string;
  readonly isIn: boolean;
  readonly isLocked: boolean;
  /** The sentences that name it, which light it. */
  readonly keys: readonly string[];
}

interface AttendanceDrawn {
  readonly absences: number | null;
  readonly lates: number | null;
  readonly words: string;
  readonly isAbsentLow: boolean;
  readonly isLateLow: boolean;
}

interface FactDrawn {
  readonly id: string;
  readonly name: string;
  readonly tip: string;
  readonly quote: string;
  readonly chips: readonly FactChip[];
  readonly bar: number | null;
  readonly value: string;
  readonly say: SayThis | null;
  readonly sayName: string;
  readonly isWanting: boolean;
  readonly lines: readonly LineDrawn[];
  readonly habit: HabitDrawn | null;
  readonly attendance: AttendanceDrawn | null;
  readonly classLine: ClassLineDrawn | null;
  readonly owed: readonly OwedWork[];
}

interface PieceAimed {
  readonly id: string;
  readonly hasNote: boolean;
}

interface BoxDrawn {
  readonly key: BoxKey;
  readonly name: string;
  readonly head: string;
  /** "2 in the Comment", '' for none. */
  readonly said: string;
  readonly isOpen: boolean;
  /** "In the Comment" stands over its facts. */
  readonly isTitled: boolean;
  /** A sentence alone under its fact passes the next one's. */
  readonly isGrouped: boolean;
  readonly loose: readonly LineDrawn[];
  readonly facts: readonly FactDrawn[];
  readonly required: readonly RequiredPart[];
  readonly canWrite: boolean;
  readonly piece: PieceAimed | null;
  /** "All 14 Assignments…", '' when all of them show. */
  readonly allPieces: string;
  /** "View All 12 Skills ›", '' for none. */
  readonly allSkills: string;
  readonly sayHabits: string;
  readonly bankPart: PartId | null;
  /** "All 48 Strength Sentences…", '' for none. */
  readonly browse: string;
}

interface SentenceDrawn {
  /** What stands before it: a space, or a break. */
  readonly gap: string;
  readonly key: string;
  readonly text: string;
  readonly box: BoxKey;
  readonly isInLastReport: boolean;
}

interface HabitNoteDrawn {
  readonly words: string;
  readonly rateIt: string;
  readonly lower: number;
}

export interface WritingShown {
  /** "Noor" */
  readonly studentName: string;
  readonly isApproved: boolean;
  /** An IE with no day, or a sentence that isn't true, stops the approval. */
  readonly isStopped: boolean;
  readonly boxes: readonly BoxDrawn[];
  readonly words: string;
  readonly sentences: readonly SentenceDrawn[];
  readonly length: string;
  readonly canGenerate: boolean;
  /** Under the comment while there is nothing to draft from. */
  readonly noMarks: string;
  /** "3 of 6 habits rated", '' once there is a comment. */
  readonly rated: string;
  readonly basis: BasisSwitch | null;
  /** Too like a classmate's. '' when it isn't. */
  readonly alike: string;
  readonly alikeTip: string;
  readonly habitNote: HabitNoteDrawn | null;
  /** An approved comment that no longer matches. '' for one that does. */
  readonly changed: string;
  readonly changes: readonly ChangeDrawn[];
}

/** What the page has open. */
interface WritingAsked {
  readonly open: readonly BoxKey[];
  readonly search: string;
  /** The box showing every assignment. */
  readonly showsAll: boolean;
  /** The id of the sentence just put in. */
  readonly added: string;
}

const changeDrawn = (change: Change, note: string): ChangeDrawn => ({
  change,
  now: nowTrueOf(change),
  isGrade: change.kind === 'grade',
  note,
});

function lineDrawn({ desk }: Sheet, line: Line, added: string): LineDrawn {
  const { at, key, text, isYours, isInMyBank, isEarlier, isInLastReport, hasOtherWays, hasOldPronouns, up, down } =
    line;
  return {
    at,
    key,
    text,
    isYours,
    isInMyBank,
    isEarlier,
    isInLastReport,
    hasOtherWays,
    hasOldPronouns,
    up,
    down,
    isClassLine: line.classLine !== null,
    change: line.change && changeDrawn(line.change, whyChanged(line.change)),
    isAdded: added !== '' && desk.rows[at]?.id === added,
  };
}

function attendanceOf({ place, rows }: Desk): AttendanceDrawn {
  const saved = readAttendance(place);
  const isSaid = rows.some(({ step }) => step === 'attendance');
  const { words, low } = attendanceNote(saved, readReports(place.classId), isSaid);
  const { absences, lates } = saved;
  return { absences, lates, words, isAbsentLow: low.includes('absences'), isLateLow: low.includes('lates') };
}

function habitOf({ habit }: Fact, { lines }: Sheet): HabitDrawn | null {
  if (!habit) return null;
  const { key, rating, isIn } = habit;
  return {
    key,
    rating,
    word: rating ? ratingWord(rating) : LABELS.notRated,
    isIn: isIn.isOn,
    isLocked: isIn.isLocked,
    keys: isIn.at.flatMap(at => lines[at]?.key ?? []),
  };
}

function factDrawn(sheet: Sheet, found: Fact, added: string): FactDrawn {
  const fact = settledFact(sheet, found);
  const { id, name, tip, quote, chips, bar, value, say, sayName, isWanting } = fact;
  const { classId, studentId, report } = sheet.desk.place;
  return {
    id,
    name,
    tip,
    quote,
    chips,
    bar,
    value,
    say,
    sayName,
    isWanting,
    lines: fact.lines.map(line => lineDrawn(sheet, line, added)),
    habit: habitOf(fact, sheet),
    attendance: id === 'attendance' ? attendanceOf(sheet.desk) : null,
    classLine: fact.classLine && classLineOf(sheet.desk, fact, fact.classLine),
    owed: id === 'missing' ? readOwedWork(classId, studentId, String(report)) : [],
  };
}

/** "+ Say More About Work Habits", '' when the bank has no more. */
function sayHabitsIn({ desk, uses }: Sheet, said: number): string {
  if (!said) return LABELS.sayHabits;
  return sentenceFor(desk, { box: 'habits', fact: '' }, uses) ? LABELS.sayMoreHabits : '';
}

function boxDrawn(sheet: Sheet, key: BoxKey, asked: WritingAsked): BoxDrawn | null {
  const { search, added } = asked;
  const view = boxView(sheet, key);
  const isFor = search.trim() !== '';
  const facts = view.facts.filter(fact => !isFor || isFound(search, fact));
  const loose = view.loose.filter(line => !isFor || isFound(search, { name: '', quote: '', lines: [line] }));
  if (isFor ? !facts.length && !loose.length : key === 'yours' && !view.said) return null;
  const isOpen = asked.open.includes(key) || view.mustOpen || isFor;
  const { name, head, isGrouped, required, canWrite, piece, more } = view;
  const closed = {
    key,
    name,
    head,
    said: view.said ? areInComment(view.said) : '',
    isOpen,
    isGrouped,
    canWrite,
    piece,
  };
  const nothing = { isTitled: false, loose: [], facts: [], required: [], allPieces: '', allSkills: '' };
  if (!isOpen) return { ...closed, ...nothing, sayHabits: '', bankPart: null, browse: '' };
  const isShort = key === 'best' && !asked.showsAll && !isFor;
  const shown = isShort ? facts.slice(0, FEW_PIECES) : facts;
  const skills = sheet.desk.facts.comps.length;
  const part = partOfBox(key);
  const fitting = part ? countFitting(sheet.desk, part) : 0;
  return {
    ...closed,
    isTitled: isGrouped && (shown[0]?.lines.length ?? 0) > 0,
    loose: loose.map(line => lineDrawn(sheet, line, added)),
    facts: shown.map(fact => factDrawn(sheet, fact, added)),
    required,
    allPieces: more > 0 ? (asked.showsAll ? LABELS.showFewer : allPieces(FEW_PIECES + more)) : '',
    allSkills: key === 'strength' && skills > 0 ? allSkills(skills) : '',
    sayHabits: key === 'habits' ? sayHabitsIn(sheet, view.said) : '',
    bankPart: part,
    browse: fitting ? allSentences(fitting, name) : '',
  };
}

function changesOf(desk: Desk, approvedOn: string): Pick<WritingShown, 'changed' | 'changes'> {
  const checked = readChecked(desk.place);
  const { changes, gradeHolds } = checked;
  if (!desk.isApproved || !changes.length)
    return { changed: isAfterPronouns(desk) ? LABELS.pronounsSince : '', changes: [] };
  const isMarks = changes.some(({ kind }) => kind === 'marks');
  const now = isMarks ? gradeNow(readHeadGrade(desk.place, desk.facts).grade, gradeHolds) : '';
  return {
    changed: changeNote(checked, approvedOn),
    changes: changes.map((change, i) => changeDrawn(change, i ? '' : now)),
  };
}

function commentDrawn(sheet: Sheet, studentName: string) {
  const { desk, lines } = sheet;
  const twin = twinOf(desk);
  const note = habitNote(desk);
  const gaps = gapsIn(desk.words, lines);
  return {
    words: desk.words,
    sentences: lines.map(({ key, text, box, isInLastReport }, i) => ({
      gap: gaps[i] ?? '',
      key,
      text,
      box,
      isInLastReport,
    })),
    length: desk.words ? lengthOf(desk.words) : '',
    canGenerate: !hasNoMarks(desk.facts),
    noMarks: hasNoMarks(desk.facts) ? noMarksFor(studentName) : '',
    rated: desk.words ? '' : ratedSoFar(desk),
    basis: basisSwitch(desk),
    alike: twin ? alikeWords(twin) : '',
    alikeTip: twin ? alikeTip(twin) : '',
    habitNote: note && { words: note.words, rateIt: rateItAs(note.lowerWord), lower: note.lower },
  };
}

/** Null while the class or the wording is on its way. `approvedOn`: "Dec 9". */
export function readWriting(
  place: CommentPlace,
  studentName: string,
  approvedOn: string,
  asked: WritingAsked,
): WritingShown | null {
  if (readFactsState(place.classId) !== 'here') return null;
  const desk = readDesk(place);
  if (!desk) return null;
  const sheet = sheetOf(desk);
  return {
    studentName,
    isApproved: desk.isApproved,
    isStopped: stopsApproval(desk) !== null,
    boxes: BOXES.flatMap(({ key }) => boxDrawn(sheet, key, asked) ?? []),
    ...commentDrawn(sheet, studentName),
    ...changesOf(desk, approvedOn),
  };
}

/** In place of the boxes until `readWriting` has an answer. */
export const readWritingWaits = (): NothingToRead => waitingFor(readEngineState());
