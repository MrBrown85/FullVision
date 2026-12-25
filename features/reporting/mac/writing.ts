// One student's comment and its boxes in one answer, as the Mac draws them (web/WritingPage.tsx).
import type { CommentPlace } from '../../../data-api/commentSaved.ts';
import { readAttendance } from '../../../data-api/commentSaved.ts';
import type { OwedWork } from '../../../data-api/commentFacts.ts';
import { readFactsState, readOwedWork } from '../../../data-api/commentFacts.ts';
import { readEngineState } from '../../../data-api/commentEngine.ts';
import { readReports } from '../../../data-api/reportComments.ts';
import { attendanceNote } from '../model/attendance.ts';
import type { BankPart } from '../model/bank.ts';
import { countFitting, partOfBox, partOfStep } from '../model/bank.ts';
import type { RequiredPart } from '../model/basis.ts';
import { boxView, FEW_PIECES, isFound, settledFact } from '../model/boxes.ts';
import { stopsApproval } from '../model/checks.ts';
import {
  allPieces,
  allSentences,
  allSkills,
  areInComment,
  bankFor,
  observationsOf,
  partSentence,
  searchNotesOf,
  seeThem,
  skillsOf,
  whyChanged,
  writeForTip,
} from '../model/composed.ts';
import type { Desk } from '../model/desk.ts';
import { readDesk } from '../model/desk.ts';
import type { NothingToRead } from '../model/empty.ts';
import { waitingFor } from '../model/empty.ts';
import type { FactChip, Fact } from '../model/facts.ts';
import { ratingWord } from '../model/habits.ts';
import { LABELS } from '../model/labels.ts';
import type { Line, Sheet } from '../model/lines.ts';
import { sheetOf } from '../model/lines.ts';
import type { BoxKey } from '../model/parts.ts';
import { BOXES } from '../model/parts.ts';
import type { SayThis } from '../model/say.ts';
import { sentenceFor } from '../model/say.ts';
import type { ChangeDrawn, CommentDrawn } from './comment.ts';
import { changeDrawn, commentDrawn } from './comment.ts';
import type { ClassLineDrawn } from './classLine.ts';
import { classLineOf } from './classLine.ts';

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
  /** "Write your own sentence for Significance." */
  readonly writeTip: string;
  readonly lines: readonly LineDrawn[];
  readonly habit: HabitDrawn | null;
  readonly attendance: AttendanceDrawn | null;
  readonly classLine: ClassLineDrawn | null;
  readonly owed: readonly OwedWork[];
  /** "See the 3" */
  readonly seeOwed: string;
}

interface RequiredDrawn extends RequiredPart {
  /** "+ Problem Sentence" */
  readonly writeName: string;
  readonly bankPart: BankPart;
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
  readonly required: readonly RequiredDrawn[];
  readonly canWrite: boolean;
  readonly piece: PieceAimed | null;
  /** "All 14 Assignments…", '' when all of them show. */
  readonly allPieces: string;
  /** "View All 12 Skills ›", '' for none. */
  readonly allSkills: string;
  readonly sayHabits: string;
  readonly bankPart: BankPart | null;
  /** "All 48 Strength Sentences…", '' for none. */
  readonly browse: string;
}

export interface WritingShown extends CommentDrawn {
  /** "Noor" */
  readonly studentName: string;
  readonly skillsTitle: string;
  readonly notesTitle: string;
  readonly notesSearch: string;
  readonly bankTitle: string;
  readonly isApproved: boolean;
  /** An IE with no day, or a sentence that isn't true, stops the approval. */
  readonly isStopped: boolean;
  readonly boxes: readonly BoxDrawn[];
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
  const work = id === 'missing' ? readOwedWork(classId, studentId, String(report)) : [];
  const owed = work.map(piece => ({ ...piece, title: piece.title || 'Untitled' }));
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
    owed,
    seeOwed: seeThem(owed.length),
    writeTip: writeForTip(name),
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
    required: required.map(each => ({
      ...each,
      writeName: partSentence(each.name),
      bankPart: partOfStep(each.step) ?? 'grade',
    })),
    allPieces: more > 0 ? (asked.showsAll ? LABELS.showFewer : allPieces(FEW_PIECES + more)) : '',
    allSkills: key === 'strength' && skills > 0 ? allSkills(skills) : '',
    sayHabits: key === 'habits' ? sayHabitsIn(sheet, view.said) : '',
    bankPart: part,
    browse: fitting ? allSentences(fitting, name) : '',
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
    skillsTitle: skillsOf(studentName),
    notesTitle: observationsOf(studentName),
    notesSearch: searchNotesOf(studentName),
    bankTitle: bankFor(studentName),
    isApproved: desk.isApproved,
    isStopped: stopsApproval(desk) !== null,
    boxes: BOXES.flatMap(({ key }) => boxDrawn(sheet, key, asked) ?? []),
    ...commentDrawn(sheet, studentName, approvedOn),
  };
}

/** In place of the boxes until `readWriting` has an answer. */
export const readWritingWaits = (): NothingToRead => waitingFor(readEngineState());
