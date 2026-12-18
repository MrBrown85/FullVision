// What shared/offline-queue.ts sets for other files to use through its bridge, as the type check sees it. Deleted with
// the bridge (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Not yet the module's own type: read through it,
// the data layer's writers show errors in files outside this batch (push()'s result, queued()'s copies, a queue
// entry's fields, an event's meta), so they read window.v2Queue by these hand-typed members, as
// before, until those files are typed against it (as shared/photo-queue.d.ts does).
declare var v2Queue: Window['v2Queue'];
interface Window {
  // The offline queue (shared/offline-queue.ts sets window.v2Queue). Only the
  // member the checked data files call is typed.
  // __fvPerf: shared/data-courses-terms.ts keeps the last 50 load timings here.
  v2Queue: {
    dropBlockedOn(localId: string, opts?: unknown): number;
    remove(id: string, opts?: { untried?: boolean }): boolean;
    has(id: string): boolean;
    deadLetter(): any[]; // any: its callers read fields QueueEntry lacks (data-quizzes.ts reads .error)
    dismissDeadLetter(id: string): void;
    subscribe(listener: (evt: { kind: string; meta: any }) => void): () => void; // any: data-bulletins.ts and data-recently-deleted.ts read meta fields QueueEventMeta types as unknown
    markReloaded(classId: string): number;
    // shared/data-categories.ts reads why waiting writes have not gone (queued, signedOut, owner).
    stats(): { queued: number; signedOut: boolean; owner: boolean; [k: string]: unknown };
    // shared/supabase.ts and shared/data.ts call these; the rest of what the queue sets is read by name.
    configure(opts?: QueueConfig): void;
    release(): void;
    [k: string]: any; // any: the rest is read by name in data*.ts, whose push() and queued() uses show errors once typed
  };
}
