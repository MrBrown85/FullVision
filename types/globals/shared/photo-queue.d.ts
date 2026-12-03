// What shared/photo-queue.js sets for other files to use, as the type check sees it.
interface Window {
  // shared/photo-queue.js. Only the member the data files call is typed.
  PhotoQueue: { wipe(): Promise<unknown> };
}
// Set on window by shared/photo-queue.js; read by name in files not type-checked yet.
declare var PhotoQueue: Window['PhotoQueue'];
