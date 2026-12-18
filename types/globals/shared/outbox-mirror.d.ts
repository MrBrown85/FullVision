// What shared/outbox-mirror.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var OutboxMirror: typeof import('../../../shared/outbox-mirror.ts').OutboxMirror;

/** The tab's copy of a store's lists (OutboxMirror.open()). */
interface OutboxMirror {
  queue(): QueueFile;
  failed(): QueueEntry[];
  /** Answers at once on localStorage; on IndexedDB with nothing lost yet, and `done` gets the store's answer. */
  save(
    list: 'q' | 'dead',
    after: QueueEntry[],
    flushedAt?: string | null,
    done?: (answer: OutboxAnswer) => void,
  ): OutboxAnswer;
  clear(): void;
  kind(): 'local' | 'idb';
  ready(cb: () => void): void;
  adopt(cb?: (taken: boolean) => void): void;
  /** cb once the copy has every write another tab had begun: at once on localStorage, which is read every time. */
  catchUp(cb: () => void): void;
  /** A save the store could not keep (a full device) waits in this tab. */
  storageFull(): boolean;
  /** IndexedDB did not answer in time: it may hold saves this page cannot read. */
  unread(): boolean;
  /** On IndexedDB, the old localStorage outbox's entries, read only (shared/offline-queue.ts _waiting). */
  others(): QueueEntry[];
}
