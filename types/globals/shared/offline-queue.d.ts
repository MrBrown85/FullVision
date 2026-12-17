// What shared/offline-queue.ts sets for other files to use through its bridge, as the type check sees it. Deleted with
// the bridge (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Not yet the module's own type: read through it, the
// data layer's writers type-check against push()'s real result and show 13 errors in files outside this batch
// (data-assessments, data-observations, data-feedback-live and others), so they read window.v2Queue by these
// hand-typed members, as before, until those files are typed against it (as shared/photo-queue.d.ts does).
declare var v2Queue: Window['v2Queue'];
interface Window {
  // The offline queue (shared/offline-queue.ts sets window.v2Queue). Only the
  // member the checked data files call is typed.
  // __fvPerf: shared/data-courses-terms.ts keeps the last 50 load timings here.
  v2Queue: {
    dropBlockedOn(localId: string, opts?: unknown): number;
    remove(id: string, opts?: { untried?: boolean }): boolean;
    has(id: string): boolean;
    deadLetter(): any[];
    dismissDeadLetter(id: string): void;
    subscribe(listener: (evt: { kind: string; meta: any }) => void): () => void;
    markReloaded(classId: string): number;
    // shared/data-categories.ts reads why waiting writes have not gone (queued, signedOut, owner).
    stats(): { queued: number; signedOut: boolean; owner: boolean; [k: string]: unknown };
    // shared/supabase.ts and shared/data.ts call these; the rest of what the queue sets is read by name.
    configure(opts?: any): void;
    release(): void;
    [k: string]: any;
  };
}
