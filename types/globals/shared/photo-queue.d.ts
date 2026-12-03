// What shared/photo-queue.js sets for other files to use, as the type check sees it.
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
// Set on window by shared/photo-queue.js; read by name in files not type-checked yet.
declare var PhotoQueue: Window['PhotoQueue'];
