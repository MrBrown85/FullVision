// What shared/offline-queue.js sets for other files to use, as the type check sees it.
interface Window {
  // The offline queue (shared/offline-queue.js sets window.v2Queue). Only the
  // member the checked data files call is typed.
  // __fvPerf: shared/data-courses-terms.js keeps the last 50 load timings here.
  v2Queue: {
    dropBlockedOn(localId: string, opts?: unknown): number;
    remove(id: string, opts?: { untried?: boolean }): boolean;
    has(id: string): boolean;
    deadLetter(): any[];
    dismissDeadLetter(id: string): void;
    subscribe(listener: (evt: { kind: string; meta: any }) => void): () => void;
    markReloaded(classId: string): number;
    // shared/data-categories.js reads why waiting writes have not gone (queued, signedOut, owner).
    stats(): { queued: number; signedOut: boolean; owner: boolean; [k: string]: unknown };
    // shared/supabase.js and shared/data.js call these; the rest of what the queue sets is read by name.
    configure(opts?: any): void;
    release(): void;
    [k: string]: any;
  };
}
