// A change noted the moment it is made. IndexedDB takes a few milliseconds to write one, and an app closed within them
// would lose it; local storage writes before the next line runs. A note comes off once IndexedDB has the change, so there
// is seldom more than one, and what is found when the store opens is what the app was closed on.
import type { Change } from './change.ts';

export interface Notes {
  note(change: Change): void;
  drop(id: string): void;
  /** Those left behind, oldest first. */
  left(): readonly Change[];
  forget(): void;
}

export function openNotes(account: string): Notes {
  // oxlint-disable-next-line eslint/no-restricted-globals -- beside the database, the other place the new layer keeps data
  const storage = localStorage;
  const start = `${account} note `;
  const keys = (): readonly string[] => Object.keys(storage).filter(key => key.startsWith(start));
  return {
    note(change) {
      try {
        storage.setItem(start + change.id, JSON.stringify(change));
      } catch {
        // No room: IndexedDB, which has far more, is writing it as well.
      }
    },
    drop: id => storage.removeItem(start + id),
    left: () =>
      keys()
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only this file writes under these names
        .map(key => JSON.parse(storage.getItem(key) ?? 'null') as Change)
        .sort((one, other) => one.madeAt - other.madeAt),
    forget: () => {
      for (const key of keys()) storage.removeItem(key);
    },
  };
}
