// A student's typed writing, whole.
import type { Fields } from './check.ts';
import { fieldsOf } from './check.ts';
import type { HandInId } from './ids.ts';
import './layer.ts';
import { WritingWork } from '../shared/writing-work.ts';
import type { Cell } from './marks.ts';
import { handInsOf, hasWriting } from './studentWork.ts';
import type { OpenedWriting } from './writingBlocks.ts';
import { openedFrom } from './writingBlocks.ts';

export type { OpenedWriting, WritingBlock, WritingLine, WritingRun } from './writingBlocks.ts';

export const writingFor = (cell: Cell, id: HandInId): Fields | null =>
  [...handInsOf(cell), ...handInsOf(cell, true)].find(one => one['id'] === id && hasWriting(one)) ?? null;

/** A student's whole writing. Null when it can't be had, or when by the time it comes it is no longer this student's. */
export async function openWriting(cell: Cell, id: HandInId): Promise<OpenedWriting | null> {
  const one = writingFor(cell, id);
  const opened: unknown = one && (await WritingWork.load(cell.classId, one));
  // The list says it has words: with none it hasn't come whole.
  return writingFor(cell, id) ? openedFrom(fieldsOf(opened)['body']) : null;
}
