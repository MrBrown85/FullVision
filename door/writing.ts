// A student's typed writing, whole. It comes with the class.
import type { Cell } from '../data-api/marks.ts';
import type { OpenedWriting } from '../data-api/writingBlocks.ts';
import { openedFrom } from '../data-api/writingBlocks.ts';
import type { HandInId } from './ids.ts';
import type { Handin } from './sentWork.ts';
import { sentOf } from './sentWork.ts';

export type { OpenedWriting, WritingBlock, WritingLine, WritingRun } from '../data-api/writingBlocks.ts';

/** Null when it is no longer among what this student is graded on. */
export const writingIn = (cell: Cell, id: HandInId): Handin | null =>
  [...sentOf(cell), ...sentOf(cell, true)].find(one => one.id === id && one.writing) ?? null;

export const openWriting = (cell: Cell, id: HandInId): Promise<OpenedWriting | null> =>
  Promise.resolve(openedFrom(writingIn(cell, id)?.writing));
