// What shared/outbox-mirror.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var OutboxMirror: typeof import('../../../shared/outbox-mirror.js').OutboxMirror;

/** The tab's copy of a store's lists (OutboxMirror.open()). */
interface OutboxMirror {
  queue(): QueueFile;
  failed(): QueueEntry[];
  save(list: 'q' | 'dead', after: QueueEntry[], flushedAt?: string | null): OutboxAnswer;
  clear(): void;
}
