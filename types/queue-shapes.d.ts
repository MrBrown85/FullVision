// Shapes for shared/offline-queue.ts (window.v2Queue, the outbox every write goes through), written so
// that file passes `tsc --strict`. No running code reads this file.

/** The params of one RPC call: open, because each endpoint takes its own. */
type QueuePayload = Record<string, unknown>;

/** What the sender is told with each attempt (shared/data.ts sends it on). */
type QueueSendOptions = Record<string, unknown>;

/** A set of ids: id → true. */
type QueueIdSet = Record<string, boolean>;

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

/** What a write to the endpoint N settles with: the server's own reply for it ({ data, error }), or the outbox's: an error
 * saying it was refused, cancelled, blocked or cleared. An endpoint the database types do not list gets the open reply. */
type QueueReply<N extends string = string> = RpcResult<N extends RpcName ? N : RpcName>;

/** What a write settles with. */
type QueueResult = { data?: unknown; error?: QueueError | null; status?: number };

/** One write in the outbox (see the Entry shape at the top of shared/offline-queue.ts). */
interface QueueEntry {
  id: string;
  created_at: string;
  owner: string | null;
  tab?: string;
  key?: string | null;
  endpoint: string;
  payload: QueuePayload;
  attempts: number;
  last_error: string | null;
  last_code?: string;
  next_at?: string;
  /** Local ids the payload carries whose create is still queued. */
  blocked_on?: string[];
  /** When the change was made, where that is earlier than created_at. */
  made_at?: string;
  sent_at?: string;
  /** What the sender checks before a write that waited may go. */
  guard?: Record<string, unknown>;
  no_retry?: boolean;
  /** The class whose reload ends a discard. */
  until_reload?: string;
  reloaded?: boolean;
  /** The one more try after a reload. */
  last_try?: boolean;
  /** Made with nobody signed in: `owner` is the last teacher here, if this device knows one. */
  no_sign_in?: boolean;
  /** The tab whose start-up re-check this entry waits on. */
  held?: string;
  /** The number of the app that queued it (shared/app-level.ts); none: an app from before it had one. */
  app?: number;
}

/** What fv-sync-queue-v1 holds, and what the outbox's copy reads from any store. */
interface QueueFile {
  entries: QueueEntry[];
  last_flush_at: string | null;
}

/** What stats() gives. */
type QueueStats = {
  queued: number;
  blocked: number;
  slow: number;
  signedOut: boolean;
  deadLettered: number;
  lastFlushAt: string | null;
  online: boolean;
  flushing: boolean;
  /** What this tab queues waits for start-up's sign-in re-check, and goes if the page leaves first. */
  signInHeld: boolean;
  owner: boolean;
  /** The store has loaded (ready() has resolved). */
  loaded: boolean;
  /** On IndexedDB: a save the device had no room for waits in this tab (shared/outbox-mirror-idb.ts). */
  storageFull: boolean;
  /**
   * IndexedDB may hold saves this page cannot read, so saves may wait (only the sync dot and Sign Out's count say so;
   * nothing clears it while the page lives): it did not answer in time, the switch is off and what it holds could not
   * be moved back, or the page was cached before the store's files.
   */
  unread: boolean;
};

/** What flush() gives. */
type QueueFlushResult = { processed: number; succeeded: number; deadLettered: number; note?: string };

/** What an event says about itself; which fields are set depends on the kind. */
type QueueEventMeta = {
  id?: string;
  ids?: string[];
  endpoint?: string;
  key?: string | null;
  payload?: QueuePayload;
  data?: unknown;
  error?: string | null;
  result?: QueueResult | null;
  attempts?: number;
  count?: number;
  from?: string;
  to?: string;
  online?: boolean;
  superseded?: boolean;
};

/** What a subscriber hears. */
type QueueEvent = { kind: string; meta: QueueEventMeta | null; stats: QueueStats };
type QueueListener = (event: QueueEvent) => void;

/** What the tabs say to each other over the BroadcastChannel. */
type QueueMessage =
  | { type: 'event'; kind: string; meta: QueueEventMeta | null }
  | { type: 'flushed'; req: string; result: QueueFlushResult }
  | { type: 'released' }
  | { type: 'flush'; force?: boolean; req?: string }
  | { type: 'resume' };

/** What configure() takes. */
type QueueConfig = {
  send?: (endpoint: string, payload: QueuePayload, options: QueueSendOptions) => unknown;
  isPaused?: () => boolean;
  onSend?: (info: { endpoint: string; fromThisTab: boolean }) => void;
  appLevel?: number;
};

/** What enqueue() and push() take. */
type QueueOpts = {
  id?: string;
  key?: string | null;
  blockedOn?: string[];
  guard?: Record<string, unknown>;
  noFlush?: boolean;
  sendOptions?: QueueSendOptions;
};

/** What enqueue() gives. */
type QueueEnqueued = { ok: boolean; id?: string; reason?: string; replaced?: string; joined?: boolean };

/** What a rewrite() callback gives for an entry it wants changed. */
type QueueRewrite = { payload?: QueuePayload; blockedOn?: string[]; key?: string };

/** A copy of a queued write, as queued() gives it. */
type QueuedCopy = { id: string; created_at: string; payload: QueuePayload };
