// What shared/photo-queue.ts sets for other files to use through its bridge, as the type check sees it. Deleted with
// the bridge (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Not yet the module's own type: the data layer reads
// window.PhotoQueue by these hand-typed members, as before, until its own files are modules (slice 6).
declare var PhotoQueue: Window['PhotoQueue'];
interface Window {
  // shared/photo-queue.ts. Only the members the data files and s/send.ts call are typed.
  PhotoQueue: {
    wipe(): Promise<unknown>;
    indexedDbStore: Function;
    release?: Function;
    // shared/supabase.ts reads these before Sign Out.
    stats(): any;
    pages(submission?: string): any[];
    send(opts?: any): Promise<any>;
    [k: string]: any;
  };
}
