// What shared/outbox-mirror.js sets for other files to use, as the type check sees it.

/** The tab's copy of a store's lists (OutboxMirror.open()). */
interface OutboxMirror {
  queue(): QueueFile;
  failed(): QueueEntry[];
  save(list: 'q' | 'dead', after: QueueEntry[], flushedAt?: string | null): OutboxAnswer;
  clear(): void;
}

interface Window {
  OutboxMirror: {
    open(store: OutboxBackend, onLost: () => void): OutboxMirror;
  };
}
// Set on window by shared/outbox-mirror.js; shared/offline-queue.js reads it by name.
declare var OutboxMirror: Window['OutboxMirror'];
