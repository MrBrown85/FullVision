// What Print Reports and the class list beside it tell each other: whose report is on screen, how many sheets each takes,
// whom the search has found, and that Hide Panels has put the list away. Kept only while that tab is open.
import { useEffect, useSyncExternalStore } from 'react';
import type { ClassId, StudentId } from '../data-api/ids.ts';
import type { Badge } from '../features/print-reports/model/fit.ts';

interface OnTab {
  readonly classId: ClassId;
  /** Whose report is on screen. Null with one student picked: they are marked as picked. */
  readonly shown: StudentId | null;
  /** In place of the grade of those whose report needs something said of it. */
  readonly badges: ReadonlyMap<StudentId, Badge>;
  /** Those whose comment prints and is not approved. */
  readonly waiting: ReadonlySet<StudentId>;
  readonly isListHidden: boolean;
  /** The list's own button brings the list back alone. */
  readonly showList: () => void;
}

let onTab: OnTab | null = null;
let found: readonly StudentId[] | null = null;
const listeners = new Set<() => void>();
const tell = () => {
  for (const listener of listeners) listener();
};
const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** For the class list. Null on every other page. */
export function usePrintList(classId: ClassId | null): OnTab | null {
  const now = useSyncExternalStore(listen, () => onTab);
  return now?.classId === classId ? now : null;
}

/** Whom the class list's search has found, null for everyone. */
export const useFound = () => useSyncExternalStore(listen, () => found);

export function useTellFound(ids: readonly StudentId[] | null): void {
  const names = ids?.join() ?? null;
  useEffect(() => {
    if ((found?.join() ?? null) === names) return;
    found = ids;
    tell();
  });
}

/** For Print Reports. */
export function useTellList(now: OnTab): void {
  useEffect(() => {
    onTab = now;
    tell();
  }, [now]);
  useEffect(
    () => () => {
      onTab = null;
      tell();
    },
    [],
  );
}
