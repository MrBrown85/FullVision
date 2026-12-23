// All that one save can change, copied before it so that its undo can put it back: a student's marks on one piece, and
// with a group every member's, since a group's save is copied to them all.
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import { readGradeUnits } from './groups.ts';
import type { StudentId } from './ids.ts';
import {
  _groupWrite,
  _syncGroupFrom,
  cellEntries,
  DIBELS_PERIODS,
  getAssessments,
  getAssignmentStatus,
  getAssignmentStatuses,
  getDibelsScore,
  getRubricCheckIds,
  getScoreComment,
  getTagById,
  Grader,
  isGroupWithheld,
  isScoreEntered,
  putCellBack,
  saveAssessments,
} from './layer.ts';
import type { Cell } from './marks.ts';
import { pieceOf } from './piece.ts';
import { isSame } from './same.ts';

export const entriesOf = ({ classId, studentId, assessmentId }: Cell): readonly unknown[] =>
  cellEntries(classId, studentId, assessmentId);

export const ticksOf = ({ classId, studentId, assessmentId }: Cell): readonly string[] =>
  listOf(getRubricCheckIds(classId, studentId, assessmentId)).map(textOf);

const WORDS = ['note', 'reportNote', 'critNote', 'critBeyond', 'critOwn'] as const;
const ROW = 'row ';

/** A reading benchmark's numbers, by the window they are for. */
const readingsOf = ({ classId, studentId, assessmentId }: Cell) =>
  Object.fromEntries(
    DIBELS_PERIODS.map(window => [window, fieldsOf(getDibelsScore(classId, studentId, assessmentId, window))]),
  );

/** Each thing a save can change, by name, in words that can be compared: each row's mark and comments, the Overall
    Comment, the status, a reading benchmark's numbers in each window, and each box ticked. A row with neither mark nor
    comment is the same as none. */
function partsOf(cell: Cell): Readonly<Record<string, string>> {
  const { classId, studentId, assessmentId } = cell;
  const piece = pieceOf(classId, assessmentId) ?? {};
  const rows = entriesOf(cell)
    .map(fieldsOf)
    .filter(entry => isScoreEntered(piece, entry) || WORDS.some(word => entry[word]));
  const saysOf = ({ score, mod, outOf, ...rest }: Readonly<Record<string, unknown>>) =>
    JSON.stringify([numberOf(score), numberOf(mod) ?? 0, numberOf(outOf), ...WORDS.map(word => textOf(rest[word]))]);
  return {
    ...Object.fromEntries(rows.map(entry => [ROW + textOf(entry['tagId']), saysOf(entry)])),
    comment: getScoreComment(classId, studentId, assessmentId),
    status: textOf(getAssignmentStatus(classId, studentId, assessmentId)),
    ...Object.fromEntries(Object.entries(readingsOf(cell)).map(([window, row]) => [window, JSON.stringify(row)])),
    ...Object.fromEntries(ticksOf(cell).map(tick => [tick, 'ticked'])),
  };
}

/** Who a group's grade doesn't reach, and the grade it keeps while every member is Missing or Excused. */
function apartOf({ classId, assessmentId }: Cell) {
  const { gradedSeparately, groupGradeAside } = pieceOf(classId, assessmentId) ?? {};
  return { gradedSeparately, groupGradeAside };
}

const APART = 'apart';
const partFor = (studentId: StudentId, part: string) => `${studentId} ${part}`;

/** Everyone a save for this cell is copied to. */
const reachedFrom = ({ classId, studentId, assessmentId }: Cell): readonly StudentId[] =>
  readGradeUnits(classId, assessmentId)?.find(({ members }) => members.includes(studentId))?.members ?? [studentId];

/** Those of them who have the group's grade: Missing and Excused members have none until the status is off. */
const sharesIn = (cell: Cell): readonly StudentId[] =>
  reachedFrom(cell).filter(id => !isGroupWithheld(cell.classId, id, cell.assessmentId));

/** What a save for this cell can change, as it is now. Ask again with the same students: one may have left the group. */
export function holdNow(cell: Cell, students = reachedFrom(cell)) {
  const apart = apartOf(cell);
  const members = students.map(studentId => {
    const own = { ...cell, studentId };
    return { cell: own, entries: entriesOf(own), ticks: ticksOf(own), readings: readingsOf(own), parts: partsOf(own) };
  });
  const parts = members.flatMap(member =>
    Object.entries(member.parts).map(([part, says]) => [partFor(member.cell.studentId, part), says] as const),
  );
  const all: Readonly<Record<string, string>> = Object.fromEntries([...parts, [APART, JSON.stringify(apart)]]);
  return { students, members, apart, shares: sharesIn(cell), parts: all };
}
export type Held = ReturnType<typeof holdNow>;
type Member = Held['members'][number];

/** The parts that differ, by name. */
export const changedIn = (was: Held, now: Held): readonly string[] =>
  [...new Set([...Object.keys(was.parts), ...Object.keys(now.parts)])].filter(
    part => was.parts[part] !== now.parts[part],
  );

/** Takes off a row's comments that the student did not have: putCellBack sends no comment that was taken out. */
function clearRowComments(was: Member, rows: readonly string[]): void {
  const { classId, studentId, assessmentId } = was.cell;
  for (const row of rows) {
    const isRow = (entry: Readonly<Record<string, unknown>>) => entry['tagId'] === row;
    const now = entriesOf(was.cell).map(fieldsOf).find(isRow);
    const before = was.entries.map(fieldsOf).find(isRow);
    const setComment = getTagById(classId, row) ? Grader.setCompetencyComment : Grader.setCriterionComment;
    if (now?.['critNote'] && !before?.['critNote']) setComment(classId, studentId, assessmentId, row, '');
    if (now?.['critBeyond'] && !before?.['critBeyond']) Grader.setWentBeyond(classId, studentId, assessmentId, row, '');
  }
}

/** Puts back the parts of one student's marks that the save changed, and leaves the rest. The status goes first: Missing
    work takes no score. No zero is written with it, since the marks are put back as they were. */
function putMemberBack(was: Member, changed: readonly string[]): void {
  const { cell } = was;
  const { classId, studentId, assessmentId } = cell;
  if (changed.includes('status')) {
    const at = `${studentId}:${assessmentId}`;
    const set = Object.entries({ ...fieldsOf(getAssignmentStatuses(classId)), [at]: was.parts['status'] });
    const statuses = Object.fromEntries(set.flatMap(([key, code]) => (code ? [[key, textOf(code)]] : [])));
    Grader.undoMarkStudentCells(classId, studentId, statuses);
  }
  for (const window of DIBELS_PERIODS.filter(each => changed.includes(each)))
    Grader.setDibels(classId, studentId, assessmentId, window, was.readings[window] ?? {});
  if (changed.includes('comment'))
    Grader.setOverallComment(classId, studentId, assessmentId, was.parts['comment'] ?? '');
  const rows = changed.filter(part => part.startsWith(ROW)).map(part => part.slice(ROW.length));
  clearRowComments(was, rows);
  const now = partsOf(cell);
  // And a row with nothing in it either time: Missing leaves a 0, which says nothing.
  const isTheirs = (entry: unknown) => {
    const id = textOf(fieldsOf(entry)['tagId']);
    return rows.includes(id) || !(ROW + id in was.parts || ROW + id in now);
  };
  const ticksOn = was.ticks.filter(tick => changed.includes(tick));
  const entries = [...entriesOf(cell).filter(entry => !isTheirs(entry)), ...was.entries.filter(isTheirs)];
  if (ticksOn.length || !isSame(entries, entriesOf(cell)))
    putCellBack(classId, studentId, assessmentId, null, entries, ticksOn);
  for (const tick of ticksOf(cell).filter(each => changed.includes(each) && !was.ticks.includes(each)))
    Grader.setTick(classId, studentId, assessmentId, tick, false);
}

function putEach({ classId, assessmentId }: Cell, was: Held, changed: readonly string[]): void {
  if (changed.includes(APART)) {
    const pieces = listOf(getAssessments(classId)).map(fieldsOf);
    saveAssessments(
      classId,
      pieces.map(piece => (piece['id'] === assessmentId ? { ...piece, ...was.apart } : piece)),
    );
  }
  for (const member of was.members) {
    const own = partFor(member.cell.studentId, '');
    const parts = changed.filter(part => part.startsWith(own)).map(part => part.slice(own.length));
    if (parts.length) putMemberBack(member, parts);
  }
}

/** Of what a save changed, all but what is on a member who has left the group's grade since. That is theirs now. */
function stillShared(cell: Cell, left: Held, changed: readonly string[]): readonly string[] {
  const shares = sharesIn(cell);
  const gone = left.shares.filter(id => id !== cell.studentId && !shares.includes(id)).map(id => partFor(id, ''));
  return changed.filter(part => !gone.some(theirs => part.startsWith(theirs)));
}

/** Whether what a save changed is still as `left`. */
export function isAs(cell: Cell, left: Held, changed: readonly string[]): boolean {
  const since = changedIn(left, holdNow(cell, left.students));
  return !stillShared(cell, left, changed).some(part => since.includes(part));
}

/** Puts back what a save changed, for each student it reached. As one group write for no member, nothing put back for
    one of them is copied to the others. A member who has come to the group's grade since the save gets what it is now. */
export function putBack(cell: Cell, was: Held, left: Held, changed: readonly string[]): void {
  const { classId, studentId, assessmentId } = cell;
  const before = cellEntries(classId, studentId, assessmentId);
  const [parts, joined] = [stillShared(cell, left, changed), sharesIn(cell).filter(id => !left.shares.includes(id))];
  _groupWrite(classId, '', assessmentId, () => putEach(cell, was, parts), arguments);
  for (const id of joined) _syncGroupFrom(classId, assessmentId, studentId, before, id);
}
