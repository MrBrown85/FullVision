// What shared/photo-queue.js sets for other files to use, as the type check sees it.
interface Window {
  // shared/photo-queue.js. Only the member the data files call is typed.
  PhotoQueue: { wipe(): Promise<unknown> };
}
