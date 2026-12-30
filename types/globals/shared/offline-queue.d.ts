// What shared/offline-queue.ts sets for other files to use through its bridge, as the type check sees it. Deleted with
// the bridge (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Written from the module's returned object, which
// `window.v2Queue = v2Queue` at the end of that file checks against it. (`typeof import(...).v2Queue` is circular:
// the module reads window.v2Queue itself.)
declare var v2Queue: Window['v2Queue'];
interface V2QueueApi {
  configure(opts?: QueueConfig): void;
  push<N extends string>(
    endpoint: N,
    payload: QueuePayload | null,
    opts?: QueueOpts,
  ): Promise<QueueReply<N>> & { refused?: string };
  enqueue(endpoint: string, payload: QueuePayload | null, opts?: QueueOpts): QueueEnqueued;
  flush(): Promise<QueueFlushResult>;
  stats(): QueueStats;
  savedUser(): { id: string } | null;
  has(id: string): boolean;
  queued(endpoint: string): QueuedCopy[];
  queuedEach(endpoints: string[]): Record<string, QueuedCopy[]>;
  rewrite(fn: (entry: QueueEntry) => QueueRewrite | null | undefined | void): number;
  remove(id: string, opts?: { untried?: boolean }): boolean;
  dropBlockedOn(localId: string, opts?: { deadLetter?: boolean; error?: string }): number;
  deadLetter(): QueueEntry[];
  dismissDeadLetter(id: string): number;
  owners(): (string | null)[];
  forget(owner: string | null): void;
  markReloaded(classId: string): number;
  releaseDiscarded(classId: string, opts?: { earlierPage?: boolean }): number;
  resume(): Promise<QueueFlushResult>;
  holdForReload(): void;
  hold(): void;
  unhold(): void;
  dropHeld(): number;
  clear(): void;
  claim(): void;
  release(): void;
  subscribe(listener: QueueListener): () => void;
  ready(): Promise<unknown>;
  whenLoaded(fn: () => void): void;
  caughtUp(): Promise<unknown> | null;
  MAX_ENTRIES: number;
  SLOW_AFTER: number;
}
interface Window {
  // The offline queue (shared/offline-queue.ts sets window.v2Queue).
  // __fvPerf: shared/data-courses-terms.ts keeps the last 50 load timings here.
  v2Queue: V2QueueApi;
}
