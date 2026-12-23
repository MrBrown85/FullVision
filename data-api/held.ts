// All that one save can change, copied before it so that its undo can put it back: a student's marks on one piece, and
// with a group every member's, since a group's save is copied to them all.
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import { timesGiven } from './given.ts';
import { gradedWith } from './groups.ts';
import type { StudentId } from './ids.ts';
import {
  _groupWrite,
  cellEntries,
  DIBELS_PERIODS,
  getAssessments,
  getAssignmentStatus,
  getAssignmentStatuses,
  getDibelsScore,
  getRubricCheckIds,
  getScoreComment,
  getScoreReportNote,
  getTagById,
  Grader,
  isPointsScored,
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

/** What an entry says besides its score: a row's own comments, and those every entry of the work carries. */
const ROW_WORDS = ['critNote', 'critBeyond', 'critOwn'] as const;
const WORDS = ['note', 'reportNote', ...ROW_WORDS] as const;
type RowWord = (typeof ROW_WORDS)[number];
const isRowWord = (word: string | undefined): word is RowWord => ROW_WORDS.some(each => each === word);
const ROW = 'row ';
type Entry = Readonly<Record<string, unknown>>;

/** A reading benchmark's numbers, by the window they are for. */
const readingsOf = ({ classId, studentId, assessmentId }: Cell) =>
  Object.fromEntries(
    DIBELS_PERIODS.map(window => [window, fieldsOf(getDibelsScore(classId, studentId, assessmentId, window))]),
  );

const isScoredIn = ({ classId, assessmentId }: Cell, entry: Entry | undefined): boolean =>
  Boolean(isScoreEntered(pieceOf(classId, assessmentId) ?? {}, entry));

/** Each thing a save can change, by name, in words that can be compared: each row's score, each comment on it, the
    Overall Comment, the Note for the Report, the status, a reading benchmark's numbers in each window, and each box ticked. Each is its own, so
    an undo of one is not stopped by another. A row with no score is the same as none. */
function partsOf(cell: Cell): Readonly<Record<string, string>> {
  const { classId, studentId, assessmentId } = cell;
  const rows = entriesOf(cell).map(fieldsOf);
  const scores = rows
    .filter(row => isScoredIn(cell, row))
    .map(({ tagId, score, mod, outOf }) => {
      const says = JSON.stringify([numberOf(score), numberOf(mod) ?? 0, numberOf(outOf)]);
      return [ROW + textOf(tagId), says] as const;
    });
  const words = rows.flatMap(row =>
    ROW_WORDS.filter(word => row[word]).map(word => [`${word} ${textOf(row['tagId'])}`, textOf(row[word])] as const),
  );
  return {
    ...Object.fromEntries([...scores, ...words]),
    comment: getScoreComment(classId, studentId, assessmentId),
    reportNote: getScoreReportNote(classId, studentId, assessmentId),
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

/** What a save for this cell can change, as it is now. Ask again with the same students: one may have left the group. */
export function holdNow(cell: Cell, students = gradedWith(cell)) {
  const apart = apartOf(cell);
  const members = students.map(studentId => {
    const own = { ...cell, studentId };
    return { cell: own, entries: entriesOf(own), ticks: ticksOf(own), readings: readingsOf(own), parts: partsOf(own) };
  });
  const parts = members.flatMap(member =>
    Object.entries(member.parts).map(([part, says]) => [partFor(member.cell.studentId, part), says] as const),
  );
  const all: Readonly<Record<string, string>> = Object.fromEntries([...parts, [APART, JSON.stringify(apart)]]);
  return { students, members, apart, parts: all, given: members.map(member => timesGiven(member.cell)) };
}
export type Held = ReturnType<typeof holdNow>;
type Member = Held['members'][number];

/** The parts that differ, by name. */
export const changedIn = (was: Held, now: Held): readonly string[] =>
  [...new Set([...Object.keys(was.parts), ...Object.keys(now.parts)])].filter(
    part => was.parts[part] !== now.parts[part],
  );

/** Puts back each comment on a row that the save changed. */
function putRowWordsBack({ cell, parts }: Member, changed: readonly string[]): void {
  const { classId, studentId, assessmentId } = cell;
  for (const part of changed) {
    const { word, row = '' } = /^(?<word>critNote|critBeyond|critOwn) (?<row>.+)$/.exec(part)?.groups ?? {};
    const setNote = getTagById(classId, row) ? Grader.setCompetencyComment : Grader.setCriterionComment;
    const setWords = { critNote: setNote, critBeyond: Grader.setWentBeyond, critOwn: Grader.setCriterionOwn };
    if (isRowWord(word)) setWords[word](classId, studentId, assessmentId, row, parts[part] ?? '');
  }
}

/** The student's entries with the scores the save changed as they were. Every comment on them stays as it is now. */
function entriesBack(was: Member, changed: readonly string[]): readonly Entry[] {
  const { classId, studentId, assessmentId } = was.cell;
  const isWord = (name: string) => WORDS.some(word => word === name);
  const pick = (entry: Entry, isPicked: (name: string) => boolean): Entry =>
    Object.fromEntries(Object.entries(entry).filter(([name]) => isPicked(name)));
  const before = was.entries.map(fieldsOf);
  const now = entriesOf(was.cell).map(fieldsOf);
  const unscored = isPointsScored(pieceOf(classId, assessmentId) ?? {}) ? null : 0;
  const blank = (entry: Entry): Entry => ({ ...pick(entry, name => !/^(mod|outOf)$/.test(name)), score: unscored });
  const onRow = (entries: readonly Entry[], row: unknown) => entries.find(entry => entry['tagId'] === row);
  // Every entry carries the Overall Comment and the Note for the Report.
  const reportNote = getScoreReportNote(classId, studentId, assessmentId);
  const shared = { note: getScoreComment(classId, studentId, assessmentId), ...(reportNote && { reportNote }) };
  const rows = [...new Set([...now, ...before].map(entry => entry['tagId']))];
  const back = rows.flatMap((row): readonly Entry[] => {
    const [then, here] = [onRow(before, row), onRow(now, row)];
    if (changed.includes(ROW + textOf(row))) {
      if (then) return [{ ...pick(then, name => !isWord(name)), ...pick(here ?? {}, isWord), ...shared }];
    } else if (then || isScoredIn(was.cell, here)) return here ? [here] : [];
    // The student had nothing on it: Missing leaves a 0, which says nothing.
    return here && ROW_WORDS.some(word => here[word]) ? [blank(here)] : [];
  });
  const isCarried = Object.entries(shared).every(([name, says]) => !says || back.some(entry => entry[name]));
  return isCarried ? back : (back.length ? back : now.slice(0, 1).map(blank)).map(entry => ({ ...entry, ...shared }));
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
  putRowWordsBack(was, changed);
  const ticksOn = was.ticks.filter(tick => changed.includes(tick));
  const entries = entriesBack(was, changed);
  if (ticksOn.length || !isSame(entries, entriesOf(cell)))
    putCellBack(classId, studentId, assessmentId, null, entries, ticksOn);
  if (changed.includes('reportNote'))
    Grader.setReportNote(classId, studentId, assessmentId, was.parts['reportNote'] ?? '');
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

/** Puts back what a save changed, for each student it reached. As one group write for no member, nothing put back for
    one of them is copied to the others. */
export function putBack(cell: Cell, was: Held, changed: readonly string[]): void {
  _groupWrite(cell.classId, '', cell.assessmentId, () => putEach(cell, was, changed), arguments);
}
