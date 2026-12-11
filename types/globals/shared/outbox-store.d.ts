// What shared/outbox-store.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var OutboxStore: typeof import('../../../shared/outbox-store.js').OutboxStore;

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
