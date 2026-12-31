// What the iPhone app keeps for the layer, in a database of its own (scripts/teacher-pack/files.mjs). A write is in it
// before `write` returns, so nothing waits to be written when the app is closed.
import type { KeptFile } from '../store.ts';

/** One write: a row, or without `value` that row gone, without `key` a whole space, or every space that starts so. */
type Write =
  | { readonly space: string; readonly key: string; readonly value: string }
  | { readonly space: string; readonly key?: string }
  | { readonly start: string };

interface FileRecord {
  readonly id: string;
  /** Whose it is: an account's, or Demo Mode's. */
  readonly owner: string;
  /** What an account's is, to its class. */
  readonly file?: Pick<KeptFile, 'id' | 'classId'>;
  /** What a photo from before Dec 29 2026 is of (before.ts). */
  readonly ids?: object;
}
interface FileKept {
  readonly meta: FileRecord;
  readonly photo: Blob;
  readonly thumb: Blob | null;
}

interface Shelf {
  /** A space's rows in the order first written. Whoever asks is the one that wrote them. */
  read<T>(space: string): readonly (readonly [string, T])[];
  /** All of them or none. Throws when there is no room. */
  write(writes: readonly Write[]): void;
  readonly files: {
    list(): Promise<readonly FileRecord[]>;
    putAll(files: readonly FileKept[]): Promise<void>;
    blobs(id: string): Promise<Pick<FileKept, 'photo' | 'thumb'> | null>;
    remove(ids: readonly string[]): Promise<void>;
  };
  hashOf(data: Blob): string | null;
  /** What the app before Dec 29 2026 left waiting, the oldest first: what it had failed to save, then the rest (before.ts). */
  outboxAtStart<T>(): readonly T[];
}

export function shelf(): Shelf {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the app gives it, and files.mjs has its shape
  return (globalThis as unknown as { readonly FullVisionTeacher: { readonly shelf: Shelf } }).FullVisionTeacher.shelf;
}

export const row = (space: string, key: string, value: unknown): Write => ({
  space,
  key,
  value: JSON.stringify(value),
});

/** The app is one page, so what is to be done alone only waits for what was asked before it. */
export function inTurn(): <T>(act: () => Promise<T>) => Promise<T> {
  let last: Promise<unknown> = Promise.resolve();
  return act => {
    const mine = last.then(act, act);
    last = mine.catch(() => undefined);
    return mine;
  };
}
