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
} from '../../../data-api/keptComments.ts';
import type { MarkingLevel } from '../../../data-api/marking.ts';
import { readMarked, readMarking } from '../../../data-api/marking.ts';
import type { Cell } from '../../../data-api/marks.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { GraderTold } from './act.ts';
import { told } from './act.ts';
import { LABELS } from './labels.ts';
import { unitsInOrder } from './queue.ts';

const DOOR = { keepComment, readGradeUnits, readKeptComments, readMarked, readMarking, readStudents };
export type OfferDoor = typeof DOOR;

const MOST = 3;

const hasName = (words: string, names: readonly string[]) => names.some(name => blankName(words, name) !== words);

/** Everyone's grades in the class's order, and whose is open: `name` is the student's, '' for a group. */
function peopleOf(cell: Cell, door: OfferDoor) {
  const students = door.readStudents(cell.classId, 'lastName');
  const namesOf = ({ members }: GradeUnit) =>
    students.filter(({ id }) => members.includes(id)).map(({ shortName }) => shortName);
  const units = unitsInOrder({ ...cell, order: students.map(({ id }) => id), byGroup: false, opened: null }, door);
  const at = units.findIndex(({ members }) => members.includes(cell.studentId));
  const open = units[at];
  const names = open ? namesOf(open) : [];
  return { units, at, names, name: open?.group ? '' : (names[0] ?? ''), namesOf };
}

/** A comment given to someone else on the same criterion. */
export interface SameAs {
  /** The student's first name, or the group's. */
  readonly who: string;
  /** What the box takes: their words, with this student's name in place of theirs. */
  readonly text: string;
}

/** Same As, for an empty box: three at most, each once. Those above in the class come first, nearest first, then those below.
    A group has no one name to change, so to or from a group a comment that names its student is left out. */
export function sameAs(cell: Cell, rowId: RowId, door: OfferDoor = DOOR): readonly SameAs[] {
  const { units, at, name, namesOf } = peopleOf(cell, door);
  const offers = [...units.slice(0, at).reverse(), ...units.slice(at + 1)].flatMap(unit => {
    const words = door.readMarked(cell.classId, unit.studentId, cell.assessmentId).comments[rowId]?.comment ?? '';
    const names = namesOf(unit);
    const [who = ''] = names;
    if (!unit.group && name) return { who, text: fillName(blankName(words, who), name) };
    return hasName(words, names) ? [] : { who: unit.group || who, text: words };
  });
  return offers.filter(({ text }, i) => text && offers.findIndex(offer => offer.text === text) === i).slice(0, MOST);
}

/** A kept comment, with this student's name filled in. */
export interface BankOffer {
  readonly text: string;
  /** "6×": how many students have it. '' for none. */
  readonly count: string;
}

interface BankLevel {
  /** '' over the Overall Comment's, which have no levels. */
  readonly name: string;
  /** 1 to 4: its colour. 0 with no name. */
  readonly level: number;
  readonly offers: readonly BankOffer[];
}

export interface CommentBank {
  /** Three at most, the most used first: those at the level picked, or once words are typed, those with them in. */
  readonly offers: readonly BankOffer[];
  /** Every one, by level, the level picked first. */
  readonly levels: readonly BankLevel[];
  /** The words typed that are in no kept comment. One of `offers` takes their place (`withOffer`). */
  readonly found: string;
  /** Add to Bank shows (`bankAdded`). */
  readonly canAdd: boolean;
  /** Everything typed is in the bank already. */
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
    return here.length ? { name: at.name, level: at.level, offers: ranked(here, name) } : [];
  });
}

/** The Comment Bank for a criterion, or with no `rowId` for the Overall Comment, as the box stands. Null where the work has
    no rubric. A group has no one name to fill in: a comment with a blank for one is not offered, and new words that name a
    member are not kept. */
export function bankAt(cell: Cell, rowId: RowId | null, typed: string, door: OfferDoor = DOOR): CommentBank | null {
  const { classId, studentId, assessmentId } = cell;
  const all = door.readKeptComments(classId, assessmentId, rowId ?? '');
  if (!all) return null;
  const { names, name } = peopleOf(cell, door);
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
    levels: rowId ? byLevel(kept, levels, picked, name) : [{ name: '', level: 0, offers: ranked(kept, name) }],
    found,
    canAdd: found.length >= 3 && !offers.length && (Boolean(name) || !hasName(found, names)),
    isKept: !isEmpty && !found,
  };
}

/** The box's words once an offer is pressed: in place of the words typed to find it, or else after what is written. */
export function withOffer(typed: string, found: string, offer: string): string {
  const at = found ? typed.lastIndexOf(found) : -1;
  const before = (at < 0 ? typed : typed.slice(0, at)).trimEnd();
  return (before && `${before} `) + offer + (at < 0 ? '' : typed.slice(at + found.length));
}

/** Said in place of saving an offer that doesn't fit. The Overall Comment (no `rowId`) has no limit. */
export const tooLong = (rowId: RowId | null, text: string): GraderTold | null =>
  told(rowId && text.length > LONGEST_KEPT ? LABELS.tooLong : '');

/** Add to Bank: keeps the new words alone, a blank in place of the name, at the level picked or else at Proficient. */
export function bankAdded(cell: Cell, rowId: RowId | null, typed: string, door: OfferDoor = DOOR): GraderTold | null {
  const { classId, studentId, assessmentId } = cell;
  const bank = bankAt(cell, rowId, typed, door);
  if (!bank?.canAdd) return null;
  const words = blankName(bank.found, peopleOf(cell, door).name);
  if (words.length > LONGEST_KEPT) return told(LABELS.tooLong);
  const levels = door.readMarking(classId, assessmentId)?.levels ?? [];
  const proficient = levels.find(({ level, plusMinus }) => level === 3 && plusMinus === 0) ?? levels[0];
  const picked = rowId && door.readMarked(classId, studentId, assessmentId).keys[rowId];
  const isAdded = door.keepComment(classId, assessmentId, rowId, picked || (proficient?.key ?? 0), words);
  return told(isAdded ? '' : LABELS.bankFull);
}
