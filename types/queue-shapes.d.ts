// Shapes for shared/offline-queue.ts (window.v2Queue, the outbox every write goes through), written so
// that file passes `tsc --strict`. No running code reads this file.

/** A server error, or what the queue makes of one. */
type QueueError = {
  message?: string | null;
  code?: string;
  name?: string;
  status?: number;
  statusCode?: number;
  /** The auth guard could not refresh the session. */
  handledSessionExpired?: boolean;
  /** The sender says this write must never go again. */
  noRetry?: boolean;
  /** With noRetry: the class whose reload ends the discard. */
  untilReload?: string;
  /** Removed from the outbox before it was sent. */
  cancelled?: boolean;
  /** The outbox was full (or storage was): the reason. */
  refused?: string;
};
