// Taking back what was just done to a class's scores, newest first: a score typed or cleared, or blank cells marked.
import { kept } from './changes.ts';
import type { ChangeId, ClassId } from './ids.ts';
import { toChangeId } from './ids.ts';
import type { RowCell } from './typed.ts';

/** What was taken back. */
export interface Undone {
  /** Where, when it was one cell. */
  readonly cell: RowCell | null;
}

interface Change extends Undone {
  readonly classId: ClassId;
  /** False once something else has changed the same cells: the newer work stays. */
  readonly stands: () => boolean;
  readonly takeBack: () => void;
  /** Names what a menu can also take back by itself (forget). */
  readonly key?: string;
}

const KEPT = 50;
const done: { readonly id: ChangeId; readonly change: Change }[] = [];
let count = 0;

export function remember(change: Change): void {
  count += 1;
  done.push({ id: toChangeId(`change-${count}`), change });
  if (done.length > KEPT) done.shift();
}

/** Drops the changes with this key: the menu that made them has just taken them back. */
export function forget(key: string): void {
  done.splice(0, done.length, ...done.filter(({ change }) => change.key !== key));
}

function undoAt(at: number): Undone | null {
  const [last] = at < 0 ? [] : done.splice(at, 1);
  if (!last?.change.stands()) return null;
  last.change.takeBack();
  return { cell: last.change.cell };
}

/** The last change made in this class, to offer it back by name. Null when there is none. */
export const lastChange = (classId: ClassId): ChangeId | null =>
  done.filter(({ change }) => change.classId === classId).at(-1)?.id ?? null;

/** Whether a change can still be taken back. */
export const canUndo = kept((id: ChangeId): boolean => done.some(each => each.id === id && each.change.stands()));

/** Takes back the last change in this class. Null when there is none, or when the cells have changed since. */
export const undoLast = (classId: ClassId): Undone | null =>
  undoAt(done.map(({ change }) => change.classId === classId).lastIndexOf(true));

/** Takes back one change. */
export const undoChange = (id: ChangeId): Undone | null => undoAt(done.findIndex(each => each.id === id));
