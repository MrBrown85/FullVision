// What shared/outbox-store.js sets for other files to use, as the type check sees it.

/** One small write to the outbox's store (see Writes at the top of shared/outbox-store.js). */
interface OutboxWrite {
  store: 'q' | 'dead' | 'meta';
  op?: 'put' | 'del' | 'save';
  /** The entry's name: its id, or for a second entry with that id, the id, NUL and 1. */
  id?: string;
  entry?: QueueEntry;
  /** The entry as this tab last saw it; null for a new one. */
  expect?: QueueEntry | null;
  /** The name of the entry a new one takes the place of. */
  replaces?: string;
  last_flush_at?: string | null;
}

/** A write the store did not apply, and what it holds in its place. */
interface OutboxLost {
  id: string;
  stored: QueueEntry | null;
}

/** What apply() answers. */
interface OutboxAnswer {
  lost: OutboxLost[];
  error: unknown;
}

/** What load() answers: the parts asked for. */
interface OutboxContents {
  entries?: QueueEntry[];
  last_flush_at?: string | null;
  dead?: QueueEntry[];
}

/** A store (OutboxStore.open()). */
interface OutboxBackend {
  load(cb: (part: OutboxContents) => void, list?: 'q' | 'dead'): void;
  apply(writes: OutboxWrite[], cb: (answer: OutboxAnswer) => void): void;
  onChange(fn: (writes: OutboxWrite[]) => void): void;
  clear(): void;
}

/** What the mirror holds: the store's lists as this tab last read or wrote them. */
interface OutboxCopy {
  entries: QueueEntry[];
  lastFlushAt: string | null | undefined;
  dead: QueueEntry[];
}

/** The tab's copy of a store's lists (OutboxStore.mirror()). */
interface OutboxMirror {
  queue(): QueueFile;
  failed(): QueueEntry[];
  save(list: 'q' | 'dead', after: QueueEntry[], flushedAt?: string | null): OutboxAnswer;
  clear(): void;
}

interface Window {
  OutboxStore: {
    open(): OutboxBackend;
    mirror(store: OutboxBackend, onLost: () => void): OutboxMirror;
    diff(store: 'q' | 'dead', before: QueueEntry[], after: QueueEntry[]): OutboxWrite[];
  };
}
// Set on window by shared/outbox-store.js; shared/offline-queue.js reads it by name.
declare var OutboxStore: Window['OutboxStore'];
