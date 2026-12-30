// Taking back what was just done to a class's scores, newest first, and doing it again: a score typed or cleared, or
// blank cells marked.
import { kept } from './changes.ts';
import type { ChangeId, ClassId } from './ids.ts';
import { toChangeId } from './ids.ts';
import type { RowCell } from './typed.ts';

/** What was taken back. */
export interface Undone {
  /** Where a mark changed, when it was one cell. */
  readonly cell: RowCell | null;
}

interface Change extends Undone {
  readonly classId: ClassId;
  /** False once something else has changed the same cells: the newer work stays. */
  readonly stands: () => boolean;
  /** True while its cell is Missing or Excused, which takes no score: it waits its turn, and so do those before it. */
  readonly isHeld?: () => boolean;
  /** Answers with the way to do it again, which says whether it did. */
  readonly takeBack: () => () => boolean;
  /** Where it changed a mark, just taken back or done again: not on a student who is graded separately since. */
  readonly shownOn?: () => RowCell | null;
  /** Names what a menu can also take back by itself (forget). */
  readonly key?: string;
  /** Not a change to scores: only its own message takes it back, never ⌘Z on a page of scores. */
  readonly isApart?: true;
}

/** `at`: how many changes there had been, with this one. */
interface Kept {
  readonly at: number;
  readonly change: Change;
}

const KEPT = 50;
const done: (Kept & { readonly id: ChangeId })[] = [];
let undone: (Kept & { readonly again: () => boolean })[] = [];
let count = 0;
let begun = 0;

/** Keeps a change to take back, and answers with its name. Nothing taken back before it can be done again. */
export function remember(change: Change): ChangeId {
  if (!change.isApart) undone = undone.filter(each => each.change.classId !== change.classId);
  count += 1;
  const id = toChangeId(`change-${count}`);
  done.push({ id, at: count, change });
  if (done.length > KEPT) done.shift();
  return id;
}

/** For a page over another, which undoes only what was done in it: undoSince, redoSince and canUndoSince take the answer. */
export function beginUndo(): number {
  begun = count;
  return begun;
}

/** Whether a newer save can go on from this change as one step: not from one made before the page over it opened. */
export const canGoOn = (id: ChangeId): boolean => done.some(each => each.id === id && each.at > begun);

/** Drops one change: a newer one takes back both. */
export function dropChange(id: ChangeId): void {
  done.splice(0, done.length, ...done.filter(each => each.id !== id));
}

/** Drops the changes with this key: the menu that made them has just taken them back. */
export function forget(key: string): void {
  undone = undone.filter(({ change }) => change.key !== key);
  done.splice(0, done.length, ...done.filter(({ change }) => change.key !== key));
}

const shown = (change: Change): Undone => ({ cell: change.shownOn ? change.shownOn() : change.cell });

function undoAt(at: number): Undone | null {
  const last = done[at];
  if (!last || last.change.isHeld?.()) return null;
  done.splice(at, 1);
  if (!last.change.stands()) return null;
  const again = last.change.takeBack();
  if (!last.change.isApart) undone.push({ at: last.at, change: last.change, again });
  return shown(last.change);
}

/** The place of this class's last change made after `since`, or -1. */
const lastOf = (list: readonly Kept[], classId: ClassId, since = 0): number =>
  list.map(({ at, change }) => !change.isApart && change.classId === classId && at > since).lastIndexOf(true);

/** The last change made in this class, to offer it back by name. Null when there is none. */
export const lastChange = (classId: ClassId): ChangeId | null => done[lastOf(done, classId)]?.id ?? null;

/** Does something, and answers with what it changed, to offer back. Null: it changed nothing, and an Undo beside it would
    take back what was done before it. `last`: lastChange. */
export function changeIn<T>(
  last: () => ChangeId | null,
  act: () => T,
): { readonly did: T; readonly change: ChangeId | null } {
  const before = last();
  const did = act();
  const change = last();
  return { did, change: change === before ? null : change };
}

/** Whether a change can still be taken back. */
export const canUndo = kept((id: ChangeId): boolean =>
  done.some(each => each.id === id && !each.change.isHeld?.() && each.change.stands()),
);

/** Whether this class has a change made since beginUndo. */
export const canUndoSince = (classId: ClassId, since: number): boolean => lastOf(done, classId, since) >= 0;

/** Takes back the last change in this class. Null when there is none, or when the cells have changed since. */
export const undoLast = (classId: ClassId): Undone | null => undoSince(classId, 0);

/** The same, but never a change from before beginUndo. */
export const undoSince = (classId: ClassId, since: number): Undone | null => undoAt(lastOf(done, classId, since));

/** Takes back one change. */
export const undoChange = (id: ChangeId): Undone | null => undoAt(done.findIndex(each => each.id === id));

/** Does again what the last undo in this class took back. Null when there is none, or when the cells have changed since. */
export const redoLast = (classId: ClassId): Undone | null => redoSince(classId, 0);

/** The same, but never a change from before beginUndo. */
export function redoSince(classId: ClassId, since: number): Undone | null {
  const last = undone[lastOf(undone, classId, since)];
  if (!last || last.change.isHeld?.()) return null;
  const others = undone.filter(each => each !== last);
  const isDone = last.again();
  undone = others; // doing it again is remembered, which is no new change
  return isDone ? shown(last.change) : null;
}
