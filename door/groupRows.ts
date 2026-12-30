// One student of a pair or group on their own: graded separately on the whole piece, or apart on one row of it; and the
// rows graded for each of them. What is copied to whom is layer/group.ts's.
import type { GroupOf } from '../data-api/groupRows.ts';
import { asGroups, hasJoined, isAlone } from '../layer/alone.ts';
import { isAlike, partKey } from '../layer/change.ts';
import type { Held } from '../layer/change.ts';
import { isWithheld } from '../layer/limits.ts';
import { may } from './access.ts';
import { kept } from './changes.ts';
import { keyOf } from './classGrades.ts';
import { groupsAmong } from './groups.ts';
import type { AssessmentId, ClassId, RowId, StudentId } from './ids.ts';
import type { Cell, Saved } from './marks.ts';
import { rowAt } from './marks.ts';
import { layer } from './parts.ts';
import { changesOf, isLocked, keepPress, separate } from './pressed.ts';
import { rubricOf } from './rubricOf.ts';
import { isSeparate, markOn, rowsSeparate, saidOn } from './separate.ts';
import { everyone } from './students.ts';

export type { GroupOf } from '../data-api/groupRows.ts';

const groupWith = ({ classId, studentId, assessmentId }: Cell) =>
  groupsAmong(
    classId,
    assessmentId,
    everyone(classId).map(({ id }) => id),
  )?.find(({ members }) => members.includes(studentId)) ?? null;

/** Null for a student in no group. */
export const readGroupOf = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): GroupOf | null => {
    const group = groupWith({ classId, studentId, assessmentId });
    if (!group) return null;
    const { label, members, graded } = group;
    const isPair = layer().work.read(classId, assessmentId)?.way === 'pair';
    return { name: label, isPair, members, separate: members.filter(id => !graded.includes(id)) };
  },
);

const GRADE = new Set(['score', 'level', 'line', 'beyond', 'tick', 'comment']);
/** What a student has of a grade that could be the group's: a line for them alone is no part of it. */
const gradeOf = (cell: Cell): readonly Held[] =>
  Object.values(asGroups(saidOn(cell)).parts).filter(({ part }) => GRADE.has(part));

/** The others whose grade could be copied: still with the group, and not Missing or Excused. */
const holdersFor = (cell: Cell): readonly Cell[] =>
  (groupWith(cell)?.graded ?? [])
    .filter(id => id !== cell.studentId)
    .map(studentId => ({ ...cell, studentId }))
    .filter(each => !isWithheld(markOn(each)));

/** Whose grade a student would take, back in the group. Null when there is nobody to copy: nothing is replaced. */
export const readGroupSource = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): StudentId | null => {
    const cell = { classId, studentId, assessmentId };
    const holders = isLocked(cell) ? [] : holdersFor(cell);
    return (holders.find(each => gradeOf(each).length) ?? holders[0])?.studentId ?? null;
  },
);

/** Whether all a student has on a piece is what their group was given: nothing on a row of their own, no comment for them
    alone, and the same as the member it would be copied from. False for a student in no group, or graded separately. */
export function holdsOnlyGroups(cell: Cell): boolean {
  const { classId, studentId, assessmentId } = cell;
  const work = layer().work.workOf(classId, assessmentId);
  if (!work || !groupWith(cell)?.graded.includes(studentId)) return false;
  const rowOf = ({ criterion, competency, checkbox }: Held): string =>
    criterion ?? competency ?? (checkbox && work.boxes[checkbox]) ?? '';
  const apart = new Set([...work.eachStudent, ...rowsSeparate(cell)]);
  const isApart = (held: Held): boolean => apart.has(rowOf(held));
  const { parts } = saidOn(cell);
  const isTheirs = (held: Held): boolean =>
    held.part === 'own' || isAlone(parts, partKey(held)) || (GRADE.has(held.part) && isApart(held));
  if (Object.values(parts).some(isTheirs)) return false;
  const source = readGroupSource(classId, studentId, assessmentId);
  if (!source) return true;
  const from = { ...cell, studentId: source };
  for (const row of rowsSeparate(from)) apart.add(row);
  const shared = (each: Cell): readonly Held[] => gradeOf(each).filter(held => !isApart(held));
  return isAlike(shared(cell), shared(from));
}

/** One who joined a graded group and has none of its grade yet: a mark for blank cells passes over them. */
export function isWaiting(cell: Cell): boolean {
  const { classId, studentId, assessmentId } = cell;
  if (!hasJoined(markOn(cell)) || gradeOf(cell).length) return false;
  const source = readGroupSource(classId, studentId, assessmentId);
  return source !== null && gradeOf({ ...cell, studentId: source }).length > 0;
}

/** What a mark holds on one row: its level, its comments and its ticks. */
function onRow(cell: Cell, rowId: RowId): readonly Held[] {
  const boxes = rubricOf(cell.classId, cell.assessmentId)?.rows.find(({ id }) => id === rowId)?.checks ?? [];
  return gradeOf(cell).filter(({ criterion, competency, checkbox }) =>
    checkbox ? boxes.some(box => box.id === checkbox) : (criterion ?? competency) === keyOf(rowId),
  );
}

/** The same for one row, and null too when they hold the same as the group there. */
export const readRowSource = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId, rowId: RowId): StudentId | null => {
    const cell = { classId, studentId, assessmentId };
    if (isLocked(cell) || isSeparate(cell)) return null;
    const from = holdersFor(cell).find(each => !rowsSeparate(each).includes(keyOf(rowId)));
    return from && !isAlike(onRow(cell, rowId), onRow(from, rowId)) ? from.studentId : null;
  },
);

/** The student keeps the grade they have as their own. Answers whether it was done. */
export const gradeSeparately = (cell: Cell): boolean => may(cell.classId, 'edit') && separate(cell, true).saved;

/** The student keeps what they have on one row, and is graded there on their own. */
export const gradeRowSeparately = (cell: Cell, rowId: RowId): boolean =>
  may(cell.classId, 'edit') && separate(cell, true, rowAt(cell, rowId)).saved;

/** Makes a change that gives one student the group's marks, so that it can be undone: they go back to being on their own,
    with what they had. */
function rejoined(cell: Cell, rowId: RowId | null, join: () => Saved): boolean {
  if (!may(cell.classId, 'edit')) return false;
  const { saved, changes } = changesOf(join);
  if (changes.length) keepPress({ classId: cell.classId, cell: { ...cell, rowId } }, changes);
  return saved.saved;
}

/** The student takes the group's grade again, in place of their own. */
export const backToGroup = (cell: Cell): boolean => rejoined(cell, null, () => separate(cell, false));

/** The student takes the group's mark on one row again. */
export const backToGroupOnRow = (cell: Cell, rowId: RowId): boolean =>
  rejoined(cell, rowId, () => separate(cell, false, rowAt(cell, rowId)));
