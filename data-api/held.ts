// All that one save can change, copied before it so that its undo can put it back: a student's marks on one piece, and
// with a group every member's, since a group's save is copied to them all.
import { fieldsOf, handBack, listOf, numberOf, textOf } from './check.ts';
import { givenNow } from './given.ts';
import { gradedWith } from './groups.ts';
import type { StudentId } from './ids.ts';
import './layer.ts';
import { cellEntries, putCellBack } from '../shared/cell-copy.ts';
import { isPointsScored, isScoreEntered } from '../shared/constants.ts';
import { getAssessments, saveAssessments } from '../shared/data-assessments.ts';
import { DIBELS_PERIODS, getDibelsScore } from '../shared/data-dibels.ts';
import { getTagById } from '../shared/data-learning-map.ts';
import { getScoreComment, getScoreReportNote } from '../shared/data-report-notes.ts';
import { getRubricCheckIds } from '../shared/data-rubrics.ts';
import {
  _groupWrite,
  _holdsGroupCopy,
  _syncGroupFrom,
  backToGroupGradeSource,
  getAssignmentStatus,
  getAssignmentStatuses,
  isGradedSeparately,
  isGroupWithheld,
} from '../shared/data-scoring.ts';
import { Grader } from '../shared/grader.ts';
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
const ROW = 'row ';
type Entry = Readonly<Record<string, unknown>>;

/** A reading benchmark's numbers, by the window they are for. */
const readingsOf = ({ classId, studentId, assessmentId }: Cell) =>
  Object.fromEntries(
    DIBELS_PERIODS.map(window => [window, fieldsOf(getDibelsScore(classId, studentId, assessmentId, window))]),
  );

export const isScoredIn = ({ classId, assessmentId }: Cell, entry: Entry | undefined): boolean =>
  Boolean(isScoreEntered(pieceOf(classId, assessmentId) ?? {}, entry));

/** Each thing a save can change, by name, in words that can be compared: each row's score, each comment on it, the
    Overall Comment, the Note for the Report, the status, a reading benchmark's numbers in each window, and each box
    ticked. An undo of one is not stopped by another. A row with no score is the same as none. */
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

/** The grade a group keeps while every member is Missing or Excused. */
const asideOf = ({ classId, assessmentId }: Cell) => pieceOf(classId, assessmentId)?.groupGradeAside;

const ASIDE = 'aside';
/** Who is graded separately. A save that only splits one off is still a step to undo, though it leaves them so. */
const SPLIT = 'split';
const partFor = (studentId: StudentId, part: string) => `${studentId} ${part}`;

/** Those a save reaches who have the group's grade: Missing and Excused members have none until the status is off. */
const sharesIn = (cell: Cell): readonly StudentId[] =>
  gradedWith(cell).filter(id => !isGroupWithheld(cell.classId, id, cell.assessmentId));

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
export function holdNow(cell: Cell, students = gradedWith(cell)) {
  const aside = asideOf(cell);
  const members = students.map(studentId => {
    const own = { ...cell, studentId };
    return { cell: own, entries: entriesOf(own), ticks: ticksOf(own), readings: readingsOf(own), parts: partsOf(own) };
  });
  const parts = members.flatMap(member =>
    Object.entries(member.parts).map(([part, says]) => [partFor(member.cell.studentId, part), says] as const),
  );
  const split = students
    .filter(id => isGradedSeparately(handBack(pieceOf(cell.classId, cell.assessmentId)), id))
    .join(' ');
  const all: Readonly<Record<string, string>> = Object.fromEntries([
    ...parts,
    [ASIDE, JSON.stringify(aside ?? null)],
    [SPLIT, split],
  ]);
  const shares = sharesIn(cell);
  // With the group's grade set aside, one who isn't Missing or Excused has none, or their own.
  const isSetAside = students.some(id => id in fieldsOf(aside));
  const copies = isSetAside ? [] : shares.filter(id => isCopyOf(cell, id));
  const given = members.map(member => givenNow(member.cell));
  return { students, members, aside, shares, copies, parts: all, given };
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
    const [, word = '', row = ''] = /^(\w+) (.+)$/.exec(part) ?? [];
    const setNote = getTagById(classId, row) ? Grader.setCompetencyComment : Grader.setCriterionComment;
    const { setWentBeyond: critBeyond, setCriterionOwn: critOwn } = Grader;
    const setWords = new Map(Object.entries({ critNote: setNote, critBeyond, critOwn }));
    setWords.get(word)?.(classId, studentId, assessmentId, row, parts[part] ?? '');
  }
}

/** The student's entries with the scores the save changed as they were. Every comment on them stays as it is now. `left`: as
    the save left them, to tell a mark given again since, which keeps its own day. */
function entriesBack(was: Member, changed: readonly string[], left: Member): readonly Entry[] {
  const { classId, studentId, assessmentId } = was.cell;
  const isWord = (name: string) => WORDS.some(word => word === name);
  const pick = (entry: Entry, isPicked: (name: string) => boolean): Entry =>
    Object.fromEntries(Object.entries(entry).filter(([name]) => isPicked(name)));
  const before = was.entries.map(fieldsOf);
  const now = entriesOf(was.cell).map(fieldsOf);
  const scores = partsOf(was.cell);
  const unscored = isPointsScored(pieceOf(classId, assessmentId) ?? {}) ? null : 0;
  const blank = (entry: Entry): Entry => ({ ...pick(entry, name => !/^(mod|outOf)$/.test(name)), score: unscored });
  const onRow = (entries: readonly Entry[], row: unknown) => entries.find(entry => entry['tagId'] === row);
  // Any of a cell's entries can carry the Overall Comment and the Note for the Report. Each goes back where it was.
  const reportNote = getScoreReportNote(classId, studentId, assessmentId);
  const shared = { note: getScoreComment(classId, studentId, assessmentId), ...(reportNote && { reportNote }) };
  const carriedBy = (entry: Entry): Entry =>
    Object.fromEntries(Object.entries(shared).map(([name, says]) => [name, entry[name] ? says : entry[name]]));
  const leftOn = (row: unknown) => onRow(left.entries.map(fieldsOf), row);
  const rows = [...new Set([...now, ...before].map(entry => entry['tagId']))];
  const back = rows.flatMap((row): readonly Entry[] => {
    const [then, here] = [onRow(before, row), onRow(now, row)];
    if (changed.includes(ROW + textOf(row))) {
      const onRowNow = here ? pick(here, name => ROW_WORDS.some(word => word === name)) : {};
      if (then) return [{ ...pick(then, name => !isWord(name)), ...onRowNow, ...carriedBy(then) }];
    } else if (then || isScoredIn(was.cell, here)) {
      // The same score has its day put back, since Clear Score gives a comment's row a new one, and no second copy of the
      // Overall Comment, which goes on every row.
      const isSameScore = then && scores[ROW + textOf(row)] === was.parts[ROW + textOf(row)];
      const isGivenSince = here && leftOn(row) && leftOn(row)?.['date'] !== here['date'];
      if (here)
        return [isSameScore ? { ...here, ...carriedBy(then), ...(!isGivenSince && { date: then['date'] }) } : here];
      // A score cleared before the save keeps its day, for the next one given. The save took off what was left of it.
      return then && !isScoredIn(was.cell, then) && !leftOn(row)
        ? [{ ...pick(then, name => !isWord(name)), ...carriedBy(then) }]
        : [];
    }
    // The student had nothing on it: Missing leaves a 0, which says nothing.
    return here && ROW_WORDS.some(word => here[word]) ? [blank(here)] : [];
  });
  const isCarried = Object.entries(shared).every(([name, says]) => !says || back.some(entry => entry[name]));
  return isCarried ? back : (back.length ? back : now.slice(0, 1).map(blank)).map(entry => ({ ...entry, ...shared }));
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
function putMemberBack(was: Member, changed: readonly string[], left: Member): void {
  const { cell } = was;
  const { classId, studentId, assessmentId } = cell;
  if (changed.includes('status')) putStatusBack(cell, was.parts['status']);
  for (const window of DIBELS_PERIODS.filter(each => changed.includes(each)))
    Grader.setDibels(classId, studentId, assessmentId, window, was.readings[window] ?? {});
  if (changed.includes('comment'))
    Grader.setOverallComment(classId, studentId, assessmentId, was.parts['comment'] ?? '');
  putRowWordsBack(was, changed);
  const ticksOn = was.ticks.filter(tick => changed.includes(tick));
  const entries = entriesBack(was, changed, left);
  if (ticksOn.length || !isSame(entries, entriesOf(cell)))
    putCellBack(classId, studentId, assessmentId, null, entries, ticksOn);
  if (changed.includes('reportNote'))
    Grader.setReportNote(classId, studentId, assessmentId, was.parts['reportNote'] ?? '');
  for (const tick of ticksOf(cell).filter(each => changed.includes(each) && !was.ticks.includes(each)))
    Grader.setTick(classId, studentId, assessmentId, tick, false);
}

/** Whether a Missing or Excused student has a mark, comment or tick of their own under it, from before the work was given
    to a group. Taken off, the group's grade goes over it. The 0 Missing leaves is no mark. */
const hasOwnUnder = (was: Held, { cell, parts }: Member): boolean =>
  !was.shares.includes(cell.studentId) &&
  Object.entries(parts).some(
    ([part, says]) => part.startsWith(ROW) || says === 'ticked' || (part === 'comment' && says !== ''),
  );

/** The scores, and the comment, of their own under Missing or Excused that are cleared by now. Where the group's was the
    same, the save that took the status off did not change them. With no one else sharing it then, what was cleared was
    their own. */
function ownCleared(was: Held, left: Held, member: Member, changed: readonly string[]): readonly string[] {
  const tookGroups = left.shares.includes(member.cell.studentId) && left.shares.length > 1;
  if (!tookGroups || !changed.includes('status') || !hasOwnUnder(was, member)) return [];
  const now = partsOf(member.cell);
  const scores = Object.keys(member.parts).filter(part => part.startsWith(ROW) && now[part] === undefined);
  return member.parts['comment'] && !now['comment'] ? [...scores, 'comment'] : scores;
}

/** The same student, as a save left them. */
const memberIn = ({ members }: Held, was: Member): Member =>
  members.find(({ cell }) => cell.studentId === was.cell.studentId) ?? was;

function putEach({ classId, studentId, assessmentId }: Cell, was: Held, changed: readonly string[], left: Held): void {
  if (changed.includes(ASIDE)) {
    const pieces = listOf(getAssessments(classId)).map(fieldsOf);
    saveAssessments(
      classId,
      handBack(pieces.map(piece => (piece['id'] === assessmentId ? { ...piece, groupGradeAside: was.aside } : piece))),
    );
  }
  for (const member of was.members) {
    const own = partFor(member.cell.studentId, '');
    const given = changed.filter(part => part.startsWith(own)).map(part => part.slice(own.length));
    const parts = [...new Set([...given, ...ownCleared(was, left, member, given)])];
    // The one it was saved for has the day it was scored put back, even with the same score.
    if (parts.length || member.cell.studentId === studentId) putMemberBack(member, parts, memberIn(left, member));
  }
}

/** Of what a save changed, all but what is on a member who has left the group's grade since. That is theirs now. */
function stillShared(cell: Cell, left: Held, changed: readonly string[]): readonly string[] {
  const shares = sharesIn(cell);
  const gone = left.shares.filter(id => id !== cell.studentId && !shares.includes(id)).map(id => partFor(id, ''));
  return changed.filter(part => part !== SPLIT && !gone.some(theirs => part.startsWith(theirs)));
}

/** Whether what a save changed is still as `left`, and no one it reached has been given another grade since. */
export function isAs(cell: Cell, left: Held, changed: readonly string[]): boolean {
  const now = holdNow(cell, left.students);
  const since = changedIn(left, now);
  const isGiven = now.given.some((grade, at) => grade !== null && !isSame(grade, left.given[at]));
  return !isGiven && !stillShared(cell, left, changed).some(part => since.includes(part));
}

/** What a score given to the whole work, or cleared, leaves as it is. A row's comments go when it is cleared. */
const APART = ['comment', 'reportNote', 'status', ...DIBELS_PERIODS].map(textOf);

/** Whether a row has a newer mark or comment, or a box a newer tick, than a save left, where that save changed nothing.
    With `rowId`, a save on that row alone: it is asked only of one that gave the mark already there, and split off a
    student who had another. */
export function isNewerBeside(cell: Cell, left: Held, changed: readonly string[], rowId: string | null): boolean {
  if (rowId && changed.some(part => part !== SPLIT)) return false;
  const others = changedIn(left, holdNow(cell, left.students)).filter(part => !changed.includes(part));
  return stillShared(cell, left, others).some(part => {
    const [, name] = part.split(' '); // none for the group's grade set aside
    return name !== undefined && !APART.includes(name) && (!rowId || part.endsWith(` ${rowId}`));
  });
}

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
  const isCopy = was.copies.includes(studentId) !== left.copies.includes(studentId) && gradedWith(cell).length > 1;
  const status = partFor(studentId, 'status');
  const own = was.members.find(member => member.cell.studentId === studentId);
  if (own && isCopy && !hasOwnUnder(was, own) && parts.includes(status)) {
    putStatusBack(cell, was.parts[status]);
    _groupWrite(classId, '', assessmentId, () => putMemberBack(own, [], memberIn(left, own)), arguments);
    return;
  }
  _groupWrite(classId, '', assessmentId, () => putEach(cell, was, parts, left), arguments);
  for (const id of joined) _syncGroupFrom(classId, assessmentId, studentId, handBack(before), id);
}

/** After Missing or Excused is taken off again, by Redo. The first time, the group's grade went over the student's own mark.
    With everyone else in the group Missing or Excused by now there is no one to copy it from, and their own mark would
    stay: it is put as the first time left it. A group's grade that did come over it is the newest, and stays. */
export function putAsLeft(cell: Cell, back: Held, left: Held, changed: readonly string[]): void {
  const isAlone = gradedWith(cell).length > 1 && sharesIn(cell).every(id => id === cell.studentId);
  const own = partFor(cell.studentId, '');
  const now = holdNow(cell, left.students);
  if (!isAlone || !left.shares.includes(cell.studentId) || !now.shares.includes(cell.studentId)) return;
  const stayed = changed.filter(
    part => part.startsWith(own) && now.parts[part] === back.parts[part] && now.parts[part] !== left.parts[part],
  );
  const { classId, assessmentId } = cell;
  if (stayed.length) _groupWrite(classId, '', assessmentId, () => putEach(cell, left, stayed, left), arguments);
}
