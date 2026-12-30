// What a comment box offers, to press instead of typing: Same As, and the Comment Bank.
import type { GradeUnit } from '../../../data-api/groups.ts';
import { readGradeUnits } from '../../../data-api/groups.ts';
import type { RowId } from '../../../data-api/ids.ts';
import type { KeptComment } from '../../../data-api/keptComments.ts';
import {
  blankName,
  fillName,
  keepComment,
  LONGEST_KEPT,
  newWords,
  readKeptComments,
  readLastComment,
} from '../../../data-api/keptComments.ts';
import type { MarkingLevel } from '../../../data-api/marking.ts';
import { readBoxes, readMarked, readMarking } from '../../../data-api/marking.ts';
import type { Cell } from '../../../data-api/marks.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { GraderTold } from './act.ts';
import { refusedOf, told } from './act.ts';
import { LABELS } from './labels.ts';
import { namesSomeone } from './names.ts';
import { unitsInOrder } from './queue.ts';

const DOOR = {
  keepComment,
  readGradeUnits,
  readKeptComments,
  readLastComment,
  readBoxes,
  readMarked,
  readMarking,
  readStudents,
};
export type OfferDoor = typeof DOOR;

const MOST = 3;

/** Everyone's grades in the class's order, and which is open. `nameOf` is a student's first name, '' for a group. */
function peopleOf(cell: Cell, door: OfferDoor) {
  const students = door.readStudents(cell.classId, 'lastName');
  const units = unitsInOrder(
    { ...cell, order: students.map(({ id }) => id), byGroup: false, opened: null, run: null, isFirst: false },
    door,
  );
  const at = units.findIndex(({ members }) => members.includes(cell.studentId));
  const nameOf = ({ group, studentId }: GradeUnit) =>
    group ? '' : (students.find(({ id }) => id === studentId)?.shortName ?? '');
  const open = units[at];
  return { students, units, at, name: open ? nameOf(open) : '', nameOf };
}

/** A comment given to someone else on the same criterion. */
export interface SameAs {
  /** The student's first name, or the group's. */
  readonly who: string;
  /** What the box takes: their words, with this student's name in place of theirs. */
  readonly text: string;
}

/** Same As, for an empty box: three at most, each once. Those above in the class come first, nearest first, then those below.
    One that still names anyone in the class once theirs is changed is not offered. A group has no one name to change. */
export function sameAs(cell: Cell, rowId: RowId, door: OfferDoor = DOOR): readonly SameAs[] {
  const { students, units, at, name, nameOf } = peopleOf(cell, door);
  const offers = [...units.slice(0, at).reverse(), ...units.slice(at + 1)].flatMap(unit => {
    const words = door.readBoxes(cell.classId, unit.studentId, cell.assessmentId).rows[rowId]?.comment ?? '';
    const from = nameOf(unit);
    const blanked = name && from ? blankName(words, from) : words;
    if (!words || namesSomeone(blanked, students)) return [];
    return { who: unit.group || from, text: fillName(blanked, name) };
  });
  return offers.filter(({ text }, i) => offers.findIndex(offer => offer.text === text) === i).slice(0, MOST);
}

interface LastTime {
  /** "Last Time, Lab Report:" */
  readonly label: string;
  readonly words: string;
}

/** The student's own last comment on what this criterion asks, from earlier work, to read above the box. A group has none. */
export function lastTime(cell: Cell, rowId: RowId, door: OfferDoor = DOOR): LastTime | null {
  const { classId, studentId, assessmentId } = cell;
  const last = peopleOf(cell, door).name ? door.readLastComment(classId, studentId, assessmentId, rowId) : null;
  return last && { label: `${[LABELS.lastTime, last.title].filter(Boolean).join(', ')}:`, words: last.words };
}

/** A kept comment, with this student's name filled in. */
interface BankOffer {
  readonly text: string;
  /** "6×": how many students have it. '' for none. */
  readonly count: string;
}

interface BankLevel {
  /** '' over the Overall Comment's, which have no levels. */
  readonly name: string;
  /** 1 to 4: its colour. 0 with no name. */
  readonly level: number;
  readonly picks: readonly BankOffer[];
}

export interface CommentBank {
  /** Three at most, the most used first: those at the level picked, or once words are typed, those with them in. */
  readonly offers: readonly BankOffer[];
  /** Every one, by level, the level picked first. */
  readonly levels: readonly BankLevel[];
  /** The words typed that are in no kept comment. One of `offers` takes their place (`withOffer`). */
  readonly found: string;
  /** Add to Bank shows (`bankAdded`): for new words of 3 letters or more that name nobody but this student. */
  readonly canAdd: boolean;
  /** Everything typed is in the bank. The box says so once Add to Bank has put it there. */
  readonly isKept: boolean;
}

/** Each once, the most used first. */
function ranked(kept: readonly KeptComment[], name: string): readonly BankOffer[] {
  const counts = new Map<string, number>();
  for (const { words, count } of kept) counts.set(words, Math.max(count, counts.get(words) ?? 0));
  return [...counts]
    .sort(([, a], [, b]) => b - a)
    .map(([words, count]) => ({ text: fillName(words, name), count: count ? `${count}×` : '' }));
}

/** One kept at two levels is under the first of them. */
function byLevel(kept: readonly KeptComment[], levels: readonly MarkingLevel[], picked: number, name: string) {
  const seen = new Set<string>();
  const order = [...levels].sort((a, b) => Number(b.key === picked) - Number(a.key === picked));
  return order.flatMap(at => {
    const here = kept.filter(({ level, words }) => level === at.key && !seen.has(words));
    for (const { words } of here) seen.add(words);
    return here.length ? { name: at.name, level: at.level, picks: ranked(here, name) } : [];
  });
}

/** The Comment Bank for a criterion, or with no `rowId` for the Overall Comment, as the box stands. Null where the work has
    no rubric. A group has no one name to fill in, so a comment with a blank for one is not offered. */
export function bankAt(cell: Cell, rowId: RowId | null, typed: string, door: OfferDoor = DOOR): CommentBank | null {
  const { classId, studentId, assessmentId } = cell;
  const all = door.readKeptComments(classId, assessmentId, rowId ?? '');
  if (!all) return null;
  const { students, name } = peopleOf(cell, door);
  const kept = name ? all : all.filter(({ words }) => fillName(words, '-') === words);
  const levels = door.readMarking(classId, assessmentId)?.levels ?? [];
  const picked = rowId ? (door.readMarked(classId, studentId, assessmentId).keys[rowId] ?? 0) : 0;
  const isEmpty = !typed.trim();
  const found = newWords(
    typed,
    kept.map(({ words }) => words),
    name,
  );
  const isOffered = ({ level, words }: KeptComment) =>
    isEmpty
      ? !picked || level === picked
      : Boolean(found) && fillName(words, name).toLowerCase().includes(found.toLowerCase());
  const offers = ranked(kept.filter(isOffered), name).slice(0, MOST);
  return {
    offers,
    levels: rowId ? byLevel(kept, levels, picked, name) : [{ name: '', level: 0, picks: ranked(kept, name) }],
    found,
    canAdd: found.length >= 3 && !offers.length && !namesSomeone(blankName(found, name), students),
    isKept: !isEmpty && !found,
  };
}

/** Every comment kept on the work's rubric, its criteria's and its overall ones, the most used first: what a comment on the
    writing can start from. Empty with no rubric, or none kept. */
export function wholeBank(cell: Cell, door: OfferDoor = DOOR): readonly BankOffer[] {
  const { classId, assessmentId } = cell;
  const rows = door.readMarking(classId, assessmentId)?.rows ?? [];
  const all = [...rows.map(({ id }) => id), '' as const].flatMap(
    rowId => door.readKeptComments(classId, assessmentId, rowId) ?? [],
  );
  const { name } = peopleOf(cell, door);
  return ranked(name ? all : all.filter(({ words }) => fillName(words, '-') === words), name);
}

/** Whether the work has a rubric to keep comments on. */
export const hasBank = ({ classId, assessmentId }: Cell, door: OfferDoor = DOOR): boolean =>
  door.readKeptComments(classId, assessmentId, '') !== null;

/** Keeps a comment on the writing as one of the rubric's overall comments, a blank in place of the student's name. */
export function pinBanked(cell: Cell, text: string, door: OfferDoor = DOOR): GraderTold | null {
  const words = blankName(text, peopleOf(cell, door).name);
  const isLong = tooLong(words);
  if (isLong) return isLong;
  const answer = door.keepComment(cell.classId, cell.assessmentId, null, 0, words);
  return answer.saved || answer.why !== 'full' ? refusedOf(answer) : told(LABELS.bankFull);
}

/** The box's words once an offer is pressed: in place of the words typed to find it, or else after what is written. */
export function withOffer(typed: string, found: string, offer: string): string {
  const at = found ? typed.lastIndexOf(found) : -1;
  const before = (at < 0 ? typed : typed.slice(0, at)).trimEnd();
  return (before && `${before} `) + offer + (at < 0 ? '' : typed.slice(at + found.length));
}

/** ↓ and ↑ go through what an empty box offers, showing each whole in grey: `grey` is the one there, '' for none, and Enter
    takes it. Null for any other key, which does what it always does. */
export function greyAfter(key: string, grey: string, texts: readonly string[]): string | null {
  const step = key === 'ArrowDown' ? 1 : key === 'ArrowUp' && grey ? -1 : 0;
  const all = [...new Set(texts)];
  return step && all.length ? (all[Math.min(all.indexOf(grey) + step, all.length - 1)] ?? '') : null;
}

/** Said in place of saving an offer that takes the comment past what one holds. */
export const tooLong = (text: string): GraderTold | null => told(text.length > LONGEST_KEPT ? LABELS.tooLong : '');

/** Add to Bank: keeps the new words alone, a blank in place of the name, at the level picked or else at Proficient. */
export function bankAdded(cell: Cell, rowId: RowId | null, typed: string, door: OfferDoor = DOOR): GraderTold | null {
  const { classId, studentId, assessmentId } = cell;
  const bank = bankAt(cell, rowId, typed, door);
  if (!bank?.canAdd) return null;
  const words = blankName(bank.found, peopleOf(cell, door).name);
  const isLong = tooLong(words);
  if (isLong) return isLong;
  const levels = door.readMarking(classId, assessmentId)?.levels ?? [];
  const proficient = levels.find(({ level, plusMinus }) => level === 3 && plusMinus === 0) ?? levels[0];
  const picked = rowId && door.readMarked(classId, studentId, assessmentId).keys[rowId];
  const answer = door.keepComment(classId, assessmentId, rowId, picked || (proficient?.key ?? 0), words);
  return answer.saved || answer.why !== 'full' ? refusedOf(answer) : told(LABELS.bankFull);
}
