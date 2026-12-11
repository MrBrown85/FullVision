// What shared/outbox-store.js sets for other files to use, as the type check sees it.

/** One small write to the outbox's store (see Writes at the top of shared/outbox-store.js). */
interface OutboxWrite {
  store: 'q' | 'dead' | 'meta';
  op?: 'put' | 'del' | 'add' | 'save';
  /** The place written: an entry's id, or for a later entry with the same id, the id, NUL and which one. */
  name?: string;
  entry?: QueueEntry;
  /** The entry at that place as this tab last saw it. */
  expect?: QueueEntry | null;
  last_flush_at?: string | null;
}

/** A write the store did not apply: its place, its entry's id, and what the store holds there. */
interface OutboxLost {
  name: string;
  id: string;
  stored: QueueEntry | null;
}

/** What apply() answers. */
interface OutboxAnswer {
  lost: OutboxLost[];
  error: unknown;
}

/** What load() answers: the parts asked for, the caller's own; `text`, each value as stored. */
interface OutboxContents {
  entries?: QueueEntry[];
  last_flush_at?: string | null;
  dead?: QueueEntry[];
  text?: { q?: string | null; dead?: string | null };
}

/** A store (OutboxStore.open()). */
interface OutboxBackend {
  load(cb: (part: OutboxContents) => void, list?: 'q' | 'dead'): void;
  apply(writes: OutboxWrite[], cb: (answer: OutboxAnswer) => void): void;
  onChange(fn: (writes: OutboxWrite[]) => void): void;
  clear(): void;
}

interface Window {
  OutboxStore: {
    open(): OutboxBackend;
    diff(store: 'q' | 'dead', before: QueueEntry[], after: QueueEntry[]): OutboxWrite[];
    applied(
      list: QueueEntry[],
      writes: OutboxWrite[],
      store: 'q' | 'dead',
      told?: OutboxLost[],
    ): { list: QueueEntry[]; lost: OutboxLost[] };
    queueOf(text: string | null): QueueFile;
    deadOf(text: string | null): QueueEntry[];
  };
}
// Set on window by shared/outbox-store.js; shared/outbox-mirror.js and the data files read it by name.
declare var OutboxStore: Window['OutboxStore'];
