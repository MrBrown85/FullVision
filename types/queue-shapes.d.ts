// Shapes for the queue of unsent work and its errors (window.v2Queue). Types only: nothing here runs.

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
