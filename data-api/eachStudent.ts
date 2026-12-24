// Pair and group work graded two ways: the rows of it graded for each student, set from the form. How a row goes back to
// the group, and what each member then holds, is the data layer's (shared/data-group-rows-set.ts).
import { storedPiece, writePiece } from './assessmentFields.ts';
import { kept } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, RowId, StudentId } from './ids.ts';
import { toRowId, toStudentId } from './ids.ts';
import './layer.ts';
import { isDibelsScored, isScoreEntered } from '../shared/constants.ts';
import { groupRowIds, isRowForEachStudent } from '../shared/data-group-rows.ts';
import { groupRowMovesOn } from '../shared/data-group-rows-set.ts';
import { _resolveKnownId } from '../shared/data-pending-ids.ts';
import { getRubricById, getRubricCheckIds } from '../shared/data-rubrics.ts';
import { getScores } from '../shared/data-shape-upgrades.ts';
import { Grader } from '../shared/grader.ts';

const isGrouped = (piece: Fields): boolean =>
  (piece['collaboration'] === 'pair' || piece['collaboration'] === 'group') && !isDibelsScored(piece);

/** Its rubric's rows. None for work with no rubric. */
const rowsOf = (classId: ClassId, piece: Fields): readonly Fields[] =>
  piece['rubricId']
    ? listOf(fieldsOf(getRubricById(classId, textOf(piece['rubricId'])))['criteria']).map(fieldsOf)
    : [];

export interface EachRows {
  /** The rows graded for each student now. */
  readonly rows: readonly RowId[];
  /** The rubric's rows that are this work's already, so its rubric's own setting for them no longer matters. */
  readonly owned: readonly RowId[];
  /** False while its rubric isn't here, so a row can't be changed. */
  readonly isKnown: boolean;
}

export const readEachRows = kept((classId: ClassId, id: AssessmentId): EachRows => {
  const piece = storedPiece(classId, id) ?? {};
  if (!isGrouped(piece)) return { rows: [], owned: [], isKnown: true };
  return {
    rows: listOf(piece['eachStudent']).map(toRowId),
    owned: rowsOf(classId, piece).map(row => toRowId(row['id'])),
    isKnown: groupRowIds(classId, piece) !== null,
  };
});

export type HeldMark = 'mark' | 'comment' | 'Went Beyond note' | 'checkboxes';

/** What a row going back to the group would do. */
export interface BackToGroup {
  /** Members with nothing on it, who take the group's. */
  readonly takes: readonly StudentId[];
  /** What they take. */
  readonly held: readonly HeldMark[];
  /** Members whose marks differ, who each keep their own. */
  readonly apart: readonly StudentId[];
}

const entryOf = (classId: ClassId, studentId: StudentId, id: string, rowId: RowId): Fields =>
  listOf(fieldsOf(getScores(classId))[studentId])
    .map(fieldsOf)
    .find(entry => entry['assessmentId'] === id && entry['tagId'] === rowId) ?? {};

function boxesOf(classId: ClassId, piece: Fields, rowId: RowId): readonly string[] {
  const row = rowsOf(classId, piece).find(each => each['id'] === rowId);
  return listOf(row?.['checks']).map(box => textOf(fieldsOf(box)['id']));
}

function heldBy(classId: ClassId, piece: Fields, rowId: RowId, from: readonly StudentId[]): readonly HeldMark[] {
  const id = textOf(piece['id']);
  const boxes = boxesOf(classId, piece, rowId);
  const entries = from.map(studentId => entryOf(classId, studentId, id, rowId));
  const has: Readonly<Record<HeldMark, boolean>> = {
    mark: entries.some(entry => isScoreEntered(piece, entry)),
    comment: entries.some(entry => entry['critNote']),
    'Went Beyond note': entries.some(entry => entry['critBeyond']),
    checkboxes: from.some(studentId => ticksOf(classId, studentId, id).some(box => boxes.includes(box))),
  };
  const kinds = (['mark', 'comment', 'Went Beyond note', 'checkboxes'] as const).filter(kind => has[kind]);
  return kinds.length ? kinds : ['mark'];
}

/** The row as the saved piece knows it: one made on this form has the server's id once it landed. Null for none. */
function rowIn(classId: ClassId, piece: Fields, rowId: RowId): RowId | null {
  const rows = listOf(groupRowIds(classId, piece));
  const now = [rowId, _resolveKnownId('criterion', rowId), _resolveKnownId('tag', rowId)];
  const found = now.map(textOf).find(each => rows.includes(each));
  return found ? toRowId(found) : null;
}

/** Asked of the piece as the save will leave it, so the question and the save go by the same groups. Null when the row is
    with the group already. */
export function backToGroup(classId: ClassId, piece: Fields, rowId: RowId): BackToGroup | null {
  const row = isGrouped(piece) ? rowIn(classId, piece, rowId) : null;
  const moves = row && groupRowMovesOn(classId, piece, row);
  if (!row || !moves) return null;
  const from = moves.takes.map(take => toStudentId(fieldsOf(take)['from']));
  return {
    takes: moves.takes.map(take => toStudentId(fieldsOf(take)['sid'])),
    held: heldBy(classId, piece, row, from),
    apart: moves.apart.map(toStudentId),
  };
}

export interface RowSetting {
  readonly rowId: RowId;
  readonly isEach: boolean;
  /** On a copy of the rubric: the first's row was graded for each student, so going back to the group moves marks. */
  readonly wasEach: boolean;
}

export interface RowsSet {
  /** Rows gone back to the group, and what that did. */
  readonly back: readonly (BackToGroup & { readonly rowId: RowId })[];
  /** Puts back every row this set, with the marks, comments and boxes it copied. Null when nothing was set. */
  readonly takeBack: (() => void) | null;
}

/** Every student's marks as they stand, for taking back what is done next. */
const scoresNow = (classId: ClassId): Record<string, unknown[]> =>
  Object.fromEntries(
    Object.entries(fieldsOf(structuredClone<unknown>(getScores(classId)))).map(([id, marks]) => [
      id,
      [...listOf(marks)],
    ]),
  );

const ticksOf = (classId: ClassId, studentId: StudentId, id: string): readonly string[] =>
  listOf(getRubricCheckIds(classId, studentId, id)).map(textOf);

/** Sets each row of the saved piece. */
export function setEachRows(classId: ClassId, id: AssessmentId, settings: readonly RowSetting[]): RowsSet {
  const piece = storedPiece(classId, id);
  if (!piece || !isGrouped(piece)) return { back: [], takeBack: null };
  const before = scoresNow(classId);
  const was = structuredClone({ eachStudent: piece['eachStudent'], apart: piece['apart'] });
  const back: (BackToGroup & { rowId: RowId })[] = [];
  let isSet = false;
  for (const { rowId, isEach, wasEach } of settings) {
    const row = rowIn(classId, piece, rowId);
    if (!row) continue;
    const isNow = (): boolean => Boolean(isRowForEachStudent(classId, storedPiece(classId, id), row));
    if (wasEach && !isNow()) isSet = Boolean(Grader.gradeRowIndividually(classId, id, row, true)) || isSet;
    if (isNow() === isEach) continue;
    const moves = isEach ? null : backToGroup(classId, storedPiece(classId, id) ?? {}, row);
    if (!Grader.gradeRowIndividually(classId, id, row, isEach)) continue;
    isSet = true;
    if (moves && (moves.takes.length || moves.apart.length)) back.push({ ...moves, rowId: row });
  }
  if (!isSet) return { back, takeBack: null };
  const after = scoresNow(classId);
  const takeBack = () => {
    const now = storedPiece(classId, id);
    if (!now) return;
    const { eachStudent: _each, apart: _apart, ...rest } = now;
    writePiece(classId, id, {
      ...rest,
      ...(was.eachStudent !== undefined && { eachStudent: was.eachStudent }),
      ...(was.apart !== undefined && { apart: was.apart }),
    });
    Grader.undo(classId, before, after);
    for (const { rowId, takes } of back) for (const student of takes) clearCopied(classId, id, student, rowId, after);
  };
  return { back, takeBack };
}

/** For a member who took the group's: they had nothing, so its comments and boxes come off too. One changed since stays. */
function clearCopied(classId: ClassId, id: AssessmentId, student: StudentId, rowId: RowId, after: Fields): void {
  const was =
    listOf(after[student])
      .map(fieldsOf)
      .find(entry => entry['assessmentId'] === id && entry['tagId'] === rowId) ?? {};
  const now = entryOf(classId, student, id, rowId);
  const piece = storedPiece(classId, id) ?? {};
  if (now['critNote'] && now['critNote'] === was['critNote']) {
    if (piece['rubricId']) Grader.setCriterionComment(classId, student, id, rowId, '');
    else Grader.setCompetencyComment(classId, student, id, rowId, '');
  }
  if (now['critBeyond'] && now['critBeyond'] === was['critBeyond'])
    Grader.setWentBeyond(classId, student, id, rowId, '');
  const ticked = ticksOf(classId, student, id);
  for (const box of boxesOf(classId, piece, rowId))
    if (ticked.includes(box)) Grader.setTick(classId, student, id, box, false);
}
