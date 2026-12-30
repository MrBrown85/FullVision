// A group's rows where some are each student's own: whose a row's levels are saved for, and a line for each student graded
// there on their own.
import type { GradeUnit } from '../../../data-api/groups.ts';
import { hasOwnGrade, readGradeUnits } from '../../../data-api/groups.ts';
import type { RowId, StudentId } from '../../../data-api/ids.ts';
import type { Marked, Marking, MarkingRow } from '../../../data-api/marking.ts';
import { readBoxes, readMarked, readMarking } from '../../../data-api/marking.ts';
import type { Cell } from '../../../data-api/marks.ts';
import { readMark } from '../../../data-api/marks.ts';
import type { RowsApart } from '../../../data-api/rowsApart.ts';
import { readRowsApart } from '../../../data-api/rowsApart.ts';
import type { Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { CardChecklist, CardComment, GraderCard } from './cards.ts';
import { cardOf } from './cards.ts';
import { LABELS } from './labels.ts';
import type { GraderPlace } from './queue.ts';
import { openUnit } from './queue.ts';

const MARKS = { hasOwnGrade, readBoxes, readMark, readMarked };
export const MEMBERS_DOOR = { ...MARKS, readGradeUnits, readMarking, readRowsApart, readStudents };
type MemberReads = typeof MARKS;

/** What is given on the rows of whoever is graded together, with what the boxes under them hold. */
export const boxesOn = ({ classId, studentId, assessmentId }: Cell, door: MemberReads): Marked => ({
  ...door.readMarked(classId, studentId, assessmentId),
  comments: door.readBoxes(classId, studentId, assessmentId).rows,
});

/** One student graded on a row on their own. */
export interface MemberLine {
  readonly studentId: StudentId;
  readonly name: string;
  /** "Leo Chen, show their pages". */
  readonly spoken: string;
  /** Their pages are the ones beside the rubric. */
  readonly isShown: boolean;
  /** Missing or Excused: it takes no level. */
  readonly isLocked: boolean;
  /** Their levels, checklist and comments. */
  readonly card: GraderCard;
  /** "Leo Chen’s Checklist". */
  readonly checklistName: string;
  /** "Back to Group Grade on Roles". '' on a row graded for each student. */
  readonly back: string;
}

/** Someone who can be taken apart on a row. */
interface ApartOffer {
  readonly studentId: StudentId;
  /** "Grade Leo Chen Separately on Roles". */
  readonly label: string;
}

/** How a row of work graded two ways is graded. */
export interface RowOwn {
  /** The row is graded for each student: it has only lines. */
  readonly isEach: boolean;
  /** Whose mark the row's own levels are, and are saved for: the group's, copied to all still with it there. Null with
      nobody with it. */
  readonly savesFor: StudentId | null;
  /** The group's name, over levels that are not those of the student the grade is read from. '' for none. */
  readonly label: string;
  /** "Everyone in Group 1 is graded separately on this row." '' while someone isn't. */
  readonly allApart: string;
  /** What a screen reader calls the lines. */
  readonly linesName: string;
  readonly lines: readonly MemberLine[];
  readonly offers: readonly ApartOffer[];
}

const isApart = (rows: RowsApart, id: StudentId, rowId: RowId): boolean => Boolean(rows.apart[id]?.includes(rowId));

/** The one a group's row is saved for: the grade's own student, or the first still with the group there, but
    never one with a grade of their own. */
function savedFor(cell: Cell, unit: GradeUnit, rows: RowsApart, rowId: RowId, door: MemberReads): StudentId | null {
  const isWith = (id: StudentId) => !isApart(rows, id, rowId);
  if (isWith(unit.studentId)) return unit.studentId;
  const isGroups = (at: Cell): boolean => !door.readMark(at).locked && !door.hasOwnGrade(at);
  return unit.members.find(id => isWith(id) && isGroups({ ...cell, studentId: id })) ?? null;
}

/** Their comment on the row, and any other they hold there from before it was their own, to change or clear. */
function commentsFor(card: GraderCard, marking: Marking, student: Student, own: string, isEach: boolean) {
  const boxes = card.comments;
  const placeholder = `Only on ${student.shortName}’s sheet and page`;
  const spoken = `Comment on ${card.name} for ${student.name}`;
  const mine = (box: CardComment): CardComment => ({ ...box, label: '', spoken, placeholder });
  const held = (box: CardComment): CardComment => ({ ...box, spoken: `${box.label} for ${student.name}` });
  const ownBox = { which: 'own', label: `${student.shortName} Only`, spoken, placeholder, text: own } as const;
  if (marking.kind === 'competencies') return boxes.map(mine);
  const others = own ? [held(ownBox)] : [];
  if (marking.kind === 'singlePoint') return [...boxes.map(box => ({ ...held(box), placeholder })), ...others];
  const main = isEach ? mine(ownBox) : boxes.filter(({ which }) => which === 'comment').map(mine);
  const rest = card.heldComments.filter(({ which }) => isEach || which !== 'comment').map(held);
  return [main, rest, isEach ? [] : others].flat();
}

interface RowAt {
  readonly cell: Cell;
  readonly unit: GradeUnit;
  readonly rows: RowsApart;
  readonly marking: Marking;
  readonly students: readonly Student[];
  /** Whose pages are beside the rubric. */
  readonly shownId: StudentId;
}

function lineOf(at: RowAt, row: MarkingRow, student: Student, isEach: boolean, door: MemberReads): MemberLine {
  const cell = { ...at.cell, studentId: student.id };
  const mark = door.readMark(cell);
  const marked = door.readMarked(cell.classId, student.id, cell.assessmentId);
  const card = cardOf(row, at.marking, mark, marked, student.shortName);
  const own = marked.comments[row.id]?.own ?? '';
  return {
    studentId: student.id,
    name: student.name,
    spoken: `${student.name}, show their pages`,
    isShown: student.id === at.shownId,
    isLocked: mark.locked,
    card: { ...card, comments: commentsFor(card, at.marking, student, own, isEach), ownLine: null },
    checklistName: `${student.name}’s Checklist`,
    back: isEach ? '' : `${LABELS.backToGroup} on ${row.name}`,
  };
}

/** The line of whoever's pages show, or the first. Null for a row with no lines. */
export const lineShown = (lines: readonly MemberLine[]): MemberLine | null =>
  lines.find(({ isShown }) => isShown) ?? lines[0] ?? null;

/** The Checklist button on a row nobody shares. Graded for each student, it counts the ticks it opens: those of whoever's
    pages show. With everyone apart, it opens each one's, and counts none. */
function checklistOver({ name }: MarkingRow, checklist: CardChecklist | null, line: MemberLine | null) {
  if (!checklist) return null;
  const theirs = line?.card.checklist;
  if (!theirs) return { text: LABELS.checklist, spoken: `Checklist for ${name}, each student’s` };
  return { ...theirs, spoken: `Checklist for ${name}, ${line.name}, ${Number(theirs.text) || 0} ticked` };
}

/** One row's card, with whose it is. Everything on it but the lines is the group's. */
export function rowCard(at: RowAt, row: MarkingRow, door: MemberReads): GraderCard {
  const { cell, unit, rows, marking, students } = at;
  const isEach = rows.each.includes(row.id);
  const savesFor = isEach ? null : savedFor(cell, unit, rows, row.id, door);
  const from = { ...cell, studentId: savesFor ?? unit.studentId };
  const marked = boxesOn(from, door);
  const own = students.filter(({ id }) => unit.members.includes(id) && (isEach || isApart(rows, id, row.id)));
  const withGroup = students.filter(({ id }) => unit.members.includes(id) && !isEach && !isApart(rows, id, row.id));
  const card = cardOf(row, marking, door.readMark(from), marked, unit.group);
  const lines = own.map(student => lineOf(at, row, student, isEach, door));
  return {
    ...card,
    checklist: savesFor ? card.checklist : checklistOver(row, card.checklist, isEach ? lineShown(lines) : null),
    // With nobody's on it, the row itself has no level.
    levels: savesFor ? card.levels : card.levels.map(level => ({ ...level, isChosen: false })),
    isNotScored: savesFor !== null && card.isNotScored,
    ownLine: null,
    own: {
      isEach,
      savesFor,
      label: savesFor && savesFor !== unit.studentId ? unit.group : '',
      allApart: isEach || savesFor ? '' : `Everyone in ${unit.group} is graded separately on this row.`,
      linesName: `${row.name}, ${isEach ? LABELS.gradedIndividually : LABELS.gradedSeparately}`,
      lines,
      offers: withGroup.map(({ id, name }) => ({ studentId: id, label: `Grade ${name} Separately on ${row.name}` })),
    },
  };
}

/** Whose mark a box left on a row is saved to: the student's whose line it is on, or with none the group's there. Null once
    it is somebody else's by then. */
export function rowCellNow(
  place: GraderPlace,
  rowId: RowId,
  memberId: StudentId | null,
  door = MEMBERS_DOOR,
): Cell | null {
  const { classId, assessmentId } = place;
  const unit = openUnit(place, door);
  const rows = door.readRowsApart(classId, assessmentId);
  if (!unit || rows?.isUnknown) return null;
  const cell = { classId, assessmentId, studentId: unit.studentId };
  if (!memberId) {
    const studentId = rows
      ? rows.each.includes(rowId)
        ? null
        : savedFor(cell, unit, rows, rowId, door)
      : unit.studentId;
    return studentId && { ...cell, studentId };
  }
  const isTheirs =
    rows && unit.members.includes(memberId) && (rows.each.includes(rowId) || isApart(rows, memberId, rowId));
  return isTheirs ? { ...cell, studentId: memberId } : null;
}

/** Whose mark a key gives a level to: the student's whose line has the keyboard, or on the row's card, the group's, or
    whoever's pages show on a row graded for each. Null for nobody's: the key does nothing. */
export function keyTarget(card: GraderCard, memberId: string, openId: StudentId, shownId: StudentId): StudentId | null {
  const { own } = card;
  if (!own) return openId;
  const line = own.lines.find(({ studentId }) => studentId === (memberId || (own.isEach && shownId)));
  return line ? line.studentId : memberId ? null : own.savesFor;
}
