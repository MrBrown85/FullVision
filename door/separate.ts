// What a student's own mark says of being graded apart from their group.
import { toldApart } from '../layer/alone.ts';
import { markKey } from '../layer/change.ts';
import type { Held, MarkState } from '../layer/change.ts';
import type { Work } from '../layer/work.ts';
import type { Cell } from '../data-api/marks.ts';
import { layer } from './parts.ts';

export const markOn = ({ classId, studentId, assessmentId }: Cell): MarkState =>
  layer().changes.read(classId, markKey({ student: studentId, work: assessmentId }));

/** The same, with each member's own words told apart in a group students made. */
export function saidOn(cell: Cell): MarkState {
  const work = layer().work.workOf(cell.classId, cell.assessmentId);
  if (!work?.byStudents?.includes(cell.studentId)) return markOn(cell);
  return toldApart(work, cell.studentId, studentId => markOn({ ...cell, studentId }));
}

/** Graded Separately, on the whole work. */
export const isSeparate = (cell: Cell): boolean => markOn(cell).parts['separate/']?.put === true;

/** The rows graded apart from the group's, by what their marks are kept under. */
export const rowsSeparate = (cell: Cell): readonly string[] =>
  Object.values(markOn(cell).parts).flatMap(({ part, put, criterion, competency }) => {
    const row = criterion ?? competency;
    return part === 'separate' && put === true && row ? [row] : [];
  });

/** Whether a part of a mark is on the work as it is now. A row taken off, or a rubric deleted, keeps its marks for when it
    comes back, and until then they count as none. */
export const isShownOn = ({
  classId,
  assessmentId,
}: Pick<Cell, 'classId' | 'assessmentId'>): ((held: Held) => boolean) =>
  isPartOf(layer().work.workOf(classId, assessmentId));

/** The same, of the work as it was or would be. */
export function isPartOf(work: Pick<Work, 'rows' | 'boxes'> | null): (held: Held) => boolean {
  return ({ criterion, checkbox }) =>
    (!criterion || Boolean(work?.rows.includes(criterion))) && (!checkbox || Boolean(work && checkbox in work.boxes));
}
