// What shared/outbox-store.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var OutboxStore: typeof import('../../../shared/outbox-store.js').OutboxStore;

/** One small write to the outbox's store (see Writes at the top of shared/outbox-store.js). */
interface OutboxWrite {
  store: 'q' | 'dead' | 'meta';
  /** take: a new entry at the place of `expect` if that place still holds it, else at the end (never lost for that). */
  op?: 'put' | 'del' | 'add' | 'take' | 'save';
  /** The place written: an entry's id, or for a later entry with the same id, the id, NUL and which one. */
  name?: string;
  entry?: QueueEntry;
  /** The entry at that place as this tab last saw it. */
  expect?: QueueEntry | null;
  last_flush_at?: string | null;
}

/** A write the store did not apply: its place, its entry's id, and what the store holds there. A new entry (add or
 * take) is lost only when its id is stored already: `name` is then the id and `stored` the entry under it. */
interface OutboxLost {
  name: string;
  id: string;
  stored: QueueEntry | null;
  op?: OutboxWrite['op'];
  expect?: QueueEntry | null;
  entry?: QueueEntry;
}

/** What apply() answers. IndexedDB also says what its transaction changed (`effect`), or, when another tab wrote since
 * this tab last looked, everything it holds (`snapshot`). */
interface OutboxAnswer {
  lost: OutboxLost[];
  error: unknown;
  effect?: OutboxWrite[];
  snapshot?: OutboxContents;
}

/** What load() answers: the parts asked for, the caller's own; `text`, each value as stored. */
interface OutboxContents {
  entries?: QueueEntry[];
  last_flush_at?: string | null;
  dead?: QueueEntry[];
  text?: { q?: string | null; dead?: string | null };
  /** IndexedDB's first load when it could not put its notes back: those notes' entries, for the tab to keep. */
  unstored?: QueueEntry[];
}

/** What another tab changed, as onChange tells it: its writes as applied, or everything the store holds. */
interface OutboxChange {
  effect?: OutboxWrite[];
  snapshot?: OutboxContents;
}

/** A store (OutboxStore.open()). `sync`: answers before load or apply returns (localStorage). */
interface OutboxBackend {
  kind: 'local' | 'idb';
  sync: boolean;
  load(cb: (part: OutboxContents) => void, list?: 'q' | 'dead'): void;
  apply(writes: OutboxWrite[], cb: (answer: OutboxAnswer) => void): void;
  onChange(fn: (change: OutboxChange) => void): void;
  clear(): void;
  /** cb once the store is loaded and the old outbox, if it may be, is taken in (or moved back). */
  whenReady(cb: () => void): void;
  /** Takes the old localStorage outbox in when no tab of an older build holds its lock (IndexedDB only). */
  adopt(cb?: (taken: boolean) => void): void;
  /** Reads the store again, after every write another tab had begun (IndexedDB only). */
  catchUp?(cb: () => void): void;
  /** IndexedDB may hold saves this page cannot read: it did not answer in time, or (switch off) they did not move back. */
  unread?: boolean;
}
