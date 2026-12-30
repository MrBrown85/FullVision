// New ids for what a backup holds, so nothing is written over a class the teacher still has.
import type { Json } from './change.ts';
import { madeFirst } from './grades/for-class.ts';
import { list, text } from './reads.ts';
import { slotId } from './slot.ts';

const ANY_ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

/** The same, with each id in it given its new name. */
export const withIds = <T extends object>(all: T, nameOf: (id: string) => string): T =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the same file, but for its ids
  JSON.parse(JSON.stringify(all).replaceAll(ANY_ID, nameOf)) as T;

export interface SavedWork {
  readonly id: string;
  /** Null: it wasn't sent yet. Left out: the file doesn't say. */
  readonly madeAt?: string | null | undefined;
  readonly position: number;
}

/** New names for the work, going up in the order it was made. A class is made all at one moment, and of work of one day made
    at one moment the higher id counts later (`grades/for-class.ts`). A file that says nothing of when has only the
    teacher's own order to go by: a new piece goes at the end of its list, and stays there unless it is moved. */
export function workNames(work: readonly SavedWork[], newId: () => string): ReadonlyMap<string, string> {
  const isTold = work.some(({ madeAt }) => madeAt !== undefined);
  const placeOf = ({ position }: SavedWork): number => (isTold ? 0 : position);
  const made = ({ id, madeAt = null }: SavedWork) => ({ id, madeAt });
  const inOrder = [...work].sort((one, other) => placeOf(one) - placeOf(other) || madeFirst(made(one), made(other)));
  const names = work.map(newId).sort((one, other) => one.localeCompare(other));
  return new Map(inOrder.flatMap(({ id }, at) => (names[at] ? [[id, names[at]] as const] : [])));
}

/** An old observation of several students is one for each. The first's keeps its id, and each other's is worked out from it. */
export const idOfNote = (row: Readonly<Record<string, Json | undefined>>, student: string): string =>
  list(row['enrollment_ids'])[0] === student ? text(row['id']) : slotId('observation', text(row['id']), student);
