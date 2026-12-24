// All that one save can change, copied before it so that its undo can put it back: a student's marks on one piece, and
// with a group every member's, since a group's save is copied to them all.
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import { readGradeUnits } from './groups.ts';
import type { StudentId } from './ids.ts';
import {
  _groupWrite,
  _holdsGroupCopy,
  _syncGroupFrom,
  backToGroupGradeSource,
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
  isGradedSeparately,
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

/** The grade a group keeps while every member is Missing or Excused. */
const asideOf = ({ classId, assessmentId }: Cell) => pieceOf(classId, assessmentId)?.groupGradeAside;

const ASIDE = 'aside';
/** Who is graded separately. A save that only splits one off is still a step to undo, though it leaves them so. */
const SPLIT = 'split';
const partFor = (studentId: StudentId, part: string) => `${studentId} ${part}`;

/** Everyone a save for this cell is copied to. */
const reachedFrom = ({ classId, studentId, assessmentId }: Cell): readonly StudentId[] =>
  readGradeUnits(classId, assessmentId)?.find(({ members }) => members.includes(studentId))?.members ?? [studentId];

/** Those of them who have the group's grade: Missing and Excused members have none until the status is off. */
const sharesIn = (cell: Cell): readonly StudentId[] =>
  reachedFrom(cell).filter(id => !isGroupWithheld(cell.classId, id, cell.assessmentId));

/** Whether what a member has is the group's grade. _holdsGroupCopy takes 8 out of their own total of 10 for the 8 of 20. */
function isCopyOf({ classId, assessmentId }: Cell, id: StudentId): boolean {
  const total = (sid: string) =>
    cellEntries(classId, sid, assessmentId)
      .map(fieldsOf)
      .find(entry => entry['outOf']);
  const from = textOf(backToGroupGradeSource(classId, assessmentId, id)) || id;
  return _holdsGroupCopy(classId, assessmentId, id) && total(id)?.['outOf'] === total(from)?.['outOf'];
}

/** What a save for this cell can change, as it is now. Ask again with the same students: one may have left the group. */
export function holdNow(cell: Cell, students = reachedFrom(cell)) {
  const aside = asideOf(cell);
  const members = students.map(studentId => {
    const own = { ...cell, studentId };
    return { cell: own, entries: entriesOf(own), ticks: ticksOf(own), readings: readingsOf(own), parts: partsOf(own) };
  });
  const parts = members.flatMap(member =>
    Object.entries(member.parts).map(([part, says]) => [partFor(member.cell.studentId, part), says] as const),
  );
  const split = students.filter(id => isGradedSeparately(pieceOf(cell.classId, cell.assessmentId), id)).join(' ');
  const all: Readonly<Record<string, string>> = Object.fromEntries([
    ...parts,
    [ASIDE, JSON.stringify(aside ?? null)],
    [SPLIT, split],
  ]);
  const shares = sharesIn(cell);
  // With the group's grade set aside, one who isn't Missing or Excused has none, or their own.
  const isSetAside = students.some(id => id in fieldsOf(aside));
  const copies = isSetAside ? [] : shares.filter(id => isCopyOf(cell, id));
  return { students, members, aside, shares, copies, parts: all };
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

/** No zero is written with Missing, since the marks are put back as they were. */
function putStatusBack({ classId, studentId, assessmentId }: Cell, status: string | undefined): void {
  const at = `${studentId}:${assessmentId}`;
  const set = Object.entries({ ...fieldsOf(getAssignmentStatuses(classId)), [at]: status });
  const statuses = Object.fromEntries(set.flatMap(([key, code]) => (code ? [[key, textOf(code)]] : [])));
  Grader.undoMarkStudentCells(classId, studentId, statuses);
}

/** Puts back the parts of one student's marks that the save changed, and leaves the rest. The status goes first: Missing
    work takes no score. */
function putMemberBack(was: Member, changed: readonly string[]): void {
  const { cell } = was;
  const { classId, studentId, assessmentId } = cell;
  if (changed.includes('status')) putStatusBack(cell, was.parts['status']);
  for (const window of DIBELS_PERIODS.filter(each => changed.includes(each)))
    Grader.setDibels(classId, studentId, assessmentId, window, was.readings[window] ?? {});
  // Before the Overall Comment, which goes on every row: a row the save left alone would look changed since.
  const now = partsOf(cell);
  if (changed.includes('comment'))
    Grader.setOverallComment(classId, studentId, assessmentId, was.parts['comment'] ?? '');
  const rows = changed.filter(part => part.startsWith(ROW)).map(part => part.slice(ROW.length));
  clearRowComments(was, rows);
  // And a row that says what it did: Missing leaves a 0 on an empty one, and Clear Score gives a comment's a new day.
  const isTheirs = (entry: unknown) => {
    const id = textOf(fieldsOf(entry)['tagId']);
    return rows.includes(id) || was.parts[ROW + id] === now[ROW + id];
  };
  const ticksOn = was.ticks.filter(tick => changed.includes(tick));
  const entries = [...entriesOf(cell).filter(entry => !isTheirs(entry)), ...was.entries.filter(isTheirs)];
  if (ticksOn.length || !isSame(entries, entriesOf(cell)))
    putCellBack(classId, studentId, assessmentId, null, entries, ticksOn);
  for (const tick of ticksOf(cell).filter(each => changed.includes(each) && !was.ticks.includes(each)))
    Grader.setTick(classId, studentId, assessmentId, tick, false);
}

function putEach({ classId, studentId, assessmentId }: Cell, was: Held, changed: readonly string[]): void {
  if (changed.includes(ASIDE)) {
    const pieces = listOf(getAssessments(classId)).map(fieldsOf);
    saveAssessments(
      classId,
      pieces.map(piece => (piece['id'] === assessmentId ? { ...piece, groupGradeAside: was.aside } : piece)),
    );
  }
  for (const member of was.members) {
    const own = partFor(member.cell.studentId, '');
    const parts = changed.filter(part => part.startsWith(own)).map(part => part.slice(own.length));
    // The one it was saved for has the day it was scored put back, even with the same score.
    if (parts.length || member.cell.studentId === studentId) putMemberBack(member, parts);
  }
}

/** Of what a save changed, all but what is on a member who has left the group's grade since. That is theirs now. */
function stillShared(cell: Cell, left: Held, changed: readonly string[]): readonly string[] {
  const shares = sharesIn(cell);
  const gone = left.shares.filter(id => id !== cell.studentId && !shares.includes(id)).map(id => partFor(id, ''));
  return changed.filter(part => part !== SPLIT && !gone.some(theirs => part.startsWith(theirs)));
}

/** Whether what a save changed is still as `left`. */
export function isAs(cell: Cell, left: Held, changed: readonly string[]): boolean {
  const since = changedIn(left, holdNow(cell, left.students));
  return !stillShared(cell, left, changed).some(part => since.includes(part));
}

/** Whether a Missing or Excused student has a mark, comment or tick of their own under it, from before the work was given
    to a group. Taken off, the group's grade goes over it. The 0 Missing leaves is no mark. */
const hasOwnUnder = (was: Held, { cell, parts }: Member): boolean =>
  !was.shares.includes(cell.studentId) &&
  Object.entries(parts).some(
    ([part, says]) => part.startsWith(ROW) || says === 'ticked' || (part === 'comment' && says !== ''),
  );

/** Puts back what a save changed, for each student it reached. As one group write for no member, nothing put back for
    one of them is copied to the others. A member who has come to the group's grade since the save gets what it is now.
    One the save split off stays graded separately: their grade is their own, and back in the group they would lose it.
    Missing or Excused, put on or taken off one who has the group's grade, is undone as by hand: the grade may be a newer
    one by now, or set aside. A mark of their own that was under it is put back instead. A score that is still what it
    was has its own day put back. */
export function putBack(cell: Cell, was: Held, left: Held, changed: readonly string[]): void {
  const { classId, studentId, assessmentId } = cell;
  const before = cellEntries(classId, studentId, assessmentId);
  const [parts, joined] = [stillShared(cell, left, changed), sharesIn(cell).filter(id => !left.shares.includes(id))];
  const isCopy = was.copies.includes(studentId) !== left.copies.includes(studentId) && reachedFrom(cell).length > 1;
  const status = partFor(studentId, 'status');
  const own = was.members.find(member => member.cell.studentId === studentId);
  if (own && isCopy && !hasOwnUnder(was, own) && parts.includes(status)) {
    putStatusBack(cell, was.parts[status]);
    _groupWrite(classId, '', assessmentId, () => putMemberBack(own, []), arguments);
    return;
  }
  _groupWrite(classId, '', assessmentId, () => putEach(cell, was, parts), arguments);
  for (const id of joined) _syncGroupFrom(classId, assessmentId, studentId, before, id);
}
