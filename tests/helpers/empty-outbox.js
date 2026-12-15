/* A loaded outbox with nothing in it, for a test of what a full or stale device removes (shared/saved-copy-cleanup.js):
   with no outbox at all, nothing is removed, since one not loaded yet may hold saves. `stats` overrides its counts.
   Returns the function that puts the page's own outbox back. */
export function emptyOutbox(stats) {
  const had = Object.prototype.hasOwnProperty.call(window, 'v2Queue');
  const real = window.v2Queue;
  window.v2Queue = {
    stats: () => Object.assign({ queued: 0, deadLettered: 0, loaded: true, unread: false }, stats),
    whenLoaded: fn => fn(),
  };
  return () => {
    if (had) window.v2Queue = real;
    else delete window.v2Queue;
  };
}
