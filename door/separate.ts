// What a student's own mark says of being graded apart from their group.
import { markKey } from '../layer/change.ts';
import type { MarkState } from '../layer/change.ts';
import type { Cell } from '../data-api/marks.ts';
import { layer } from './parts.ts';

export const markOn = ({ classId, studentId, assessmentId }: Cell): MarkState =>
  layer().changes.read(classId, markKey({ student: studentId, work: assessmentId }));

/** Graded Separately, on the whole work. */
export const isSeparate = (cell: Cell): boolean => markOn(cell).parts['separate/']?.put === true;

/** The rows graded apart from the group's, by what their marks are kept under. */
export const rowsSeparate = (cell: Cell): readonly string[] =>
  Object.values(markOn(cell).parts).flatMap(({ part, put, criterion, competency }) => {
    const row = criterion ?? competency;
    return part === 'separate' && put === true && row ? [row] : [];
  });
