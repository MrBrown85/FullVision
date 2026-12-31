// What shared/photo-queue.ts sets for other files to use through its bridge, as the type check sees it. Deleted with
// the bridge (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Written from the module's returned object, which
// `window.PhotoQueue = PhotoQueue` at the end of that file checks against it. (`typeof import(...).PhotoQueue` is
// circular: the module reads window.PhotoQueue itself.)
declare var PhotoQueue: Window['PhotoQueue'];
interface PhotoQueueApi {
  indexedDbStore(name: string): PqStore;
}
interface Window {
  PhotoQueue: PhotoQueueApi;
}
