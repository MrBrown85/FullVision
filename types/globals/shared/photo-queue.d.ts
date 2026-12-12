// What shared/photo-queue.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
// Not yet the module's own type: the data layer, which must not change before the outbox's slice 2 lands, reads it by
// these hand-typed members. Points at the module when slice 6 converts the data layer.
declare var PhotoQueue: Window['PhotoQueue'];
// The data layer reads it as window.PhotoQueue, with the members it calls typed by hand, as before, until its own
// files are modules (ES modules slice 6).
interface Window {
  // shared/photo-queue.js. Only the members the data files and s/send.js call are typed.
  PhotoQueue: {
    wipe(): Promise<unknown>;
    indexedDbStore: Function;
    release?: Function;
    // shared/supabase.js reads these before Sign Out.
    stats(): any;
    pages(): any[];
    send(opts?: any): Promise<any>;
    [k: string]: any;
  };
}
