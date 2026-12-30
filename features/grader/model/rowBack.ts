// One student of a group on one row: graded there on their own, or back to the group's grade, with what that changes.
import { backToGroupOnRow, gradeRowSeparately, readRowSource } from '../../../data-api/groupRows.ts';
import type { RowId, StudentId } from '../../../data-api/ids.ts';
import type { Marking, MarkingRow } from '../../../data-api/marking.ts';
import type { Cell } from '../../../data-api/marks.ts';
import { changeIn, lastChange } from '../../../data-api/undo.ts';
import type { GraderTold } from './act.ts';
import { told } from './act.ts';
import { cardOf } from './cards.ts';
import { LABELS } from './labels.ts';
import { MEMBERS_DOOR } from './members.ts';
import type { GraderQuestion } from './returning.ts';

const nameOf = ({ classId, studentId }: Cell, door: Pick<MemberActs, 'readStudents'>): string =>
  door.readStudents(classId, 'lastName').find(({ id }) => id === studentId)?.name ?? '';
const rowNamed = ({ classId, assessmentId }: Cell, rowId: RowId, door: Pick<MemberActs, 'readMarking'>): string =>
  door.readMarking(classId, assessmentId)?.rows.find(({ id }) => id === rowId)?.name ?? '';

const ACTS = { ...MEMBERS_DOOR, backToGroupOnRow, gradeRowSeparately, lastChange, readRowSource };
type MemberActs = typeof ACTS;

/** Grade Leo Separately on one row: he keeps what he has there. */
export function rowSeparated(cell: Cell, rowId: RowId, door: MemberActs = ACTS): GraderTold | null {
  if (door.gradeRowSeparately(cell, rowId)) return null;
  const words = `${nameOf(cell, door)} could not be graded separately on ${rowNamed(cell, rowId, door)}.`;
  return told(`${words} Close the grader and try again once the class has loaded.`);
}

/** What one student has on a row, in words to compare. */
function heldBy(cell: Cell, row: MarkingRow, marking: Marking, door: MemberActs) {
  const mark = door.readMark(cell);
  const marked = door.readMarked(cell.classId, cell.studentId, cell.assessmentId);
  const { levels } = cardOf(row, marking, mark, marked, '');
  const ticks = levels.flatMap(({ checks }) => checks.filter(check => check.isTicked).map(check => check.id));
  const says = marked.comments[row.id];
  return {
    level: levels.find(({ isChosen }) => isChosen)?.spoken ?? '',
    ticks: ticks.join(),
    comment: says?.comment ?? '',
    wentBeyond: says?.wentBeyond ?? '',
  };
}
type HeldOnRow = ReturnType<typeof heldBy>;

function levelMoves({ level: was }: HeldOnRow, { level: now }: HeldOnRow, name: string, group: string, at: string) {
  if (was === now) return '';
  if (!now) return `${name}’s ${was}${at} is cleared, as ${group} has no level there.`;
  return was ? `${name}’s ${was}${at} becomes ${group}’s ${now}.` : `${name} takes ${group}’s ${now}${at}.`;
}

function wordsMove(was: string, now: string, what: string, name: string, group: string, at: string): string {
  if (was === now) return '';
  if (!now) return `${name}’s ${what}${at} is cleared, as ${group} has none.`;
  return was ? `${name}’s ${what}${at} is replaced by ${group}’s.` : `${name} takes ${group}’s ${what}${at}.`;
}

function ticksMove(mine: HeldOnRow, theirs: HeldOnRow, name: string, group: string, at: string): string {
  if (mine.ticks === theirs.ticks) return '';
  if (theirs.ticks) return `${name}’s ticked boxes${at} become ${group}’s.`;
  return `${name}’s ticked boxes${at} are cleared, as ${group} has none.`;
}

/** Each thing that changes as they go back to the group on a row. The first names the row, and the rest say "there". */
function backSentence(cell: Cell, from: StudentId, rowId: RowId, door: MemberActs): string {
  const { classId, studentId, assessmentId } = cell;
  const marking = door.readMarking(classId, assessmentId);
  const row = marking?.rows.find(({ id }) => id === rowId);
  const name = door.readStudents(classId, 'lastName').find(({ id }) => id === studentId)?.shortName;
  const group = door.readGradeUnits(classId, assessmentId)?.find(({ members }) => members.includes(studentId))?.group;
  if (!marking || !row || !name || !group) return '';
  const [mine, theirs] = [heldBy(cell, row, marking, door), heldBy({ ...cell, studentId: from }, row, marking, door)];
  const moves: readonly ((at: string) => string)[] = [
    at => levelMoves(mine, theirs, name, group, at),
    at => wordsMove(mine.comment, theirs.comment, 'comment', name, group, at),
    at => wordsMove(mine.wentBeyond, theirs.wentBeyond, 'Went Beyond note', name, group, at),
    at => ticksMove(mine, theirs, name, group, at),
  ];
  const said = moves.filter(move => move(''));
  return said.map((move, i) => move(i ? ' there' : ` on ${row.name}`)).join(' ');
}

/** What Back to Group Grade on a row asks first, naming each thing that changes. Null when nothing does. */
export function rowBackQuestion(
  cell: Cell,
  rowId: RowId,
  title: string,
  door: MemberActs = ACTS,
): GraderQuestion | null {
  const from = door.readRowSource(cell.classId, cell.studentId, cell.assessmentId, rowId);
  const message = from ? backSentence(cell, from, rowId, door) : '';
  if (!message) return null;
  const asks = `${LABELS.backToGroup} on ${rowNamed(cell, rowId, door)} in ${title || 'This Assignment'}?`;
  return { title: asks, message, yes: LABELS.backToGroup, isDanger: false };
}

/** Back to Group Grade on one row, once agreed. Its message has an Undo. */
export function rowRejoined(cell: Cell, rowId: RowId, door: MemberActs = ACTS): GraderTold | null {
  const name = nameOf(cell, door);
  const { did, change } = changeIn(
    () => door.lastChange(cell.classId),
    () => door.backToGroupOnRow(cell, rowId),
  );
  if (!did) return told(`${name} could not go back to the group’s grade. Close the grader and try again.`);
  const words = `${name} ${LABELS.backToGroup} on ${rowNamed(cell, rowId, door)}`;
  return { words, lasts: 5000, change };
}
