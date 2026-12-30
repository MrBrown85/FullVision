// What the app had waiting for today's tables when it was updated to the new database. It is one teacher's, and today's
// code throws away another's as it starts (shared/offline-queue.ts, shared/data-landing.ts). So when someone else is signed
// in, or Demo Mode is on, it is put aside here in its own teacher's rows, and put back once they are. Loaded after files.mjs
// and before any of that code.
const g = globalThis;
const { shelf } = g.FullVisionTeacher;
const kept = g.localStorage;

/* What the outbox and the upload queues read (shared/storage-kinds.ts, ONLY_HERE). One that ends in - is how the key starts. */
const WAITS = [
  'fv-sync-queue-v1',
  'fv-sync-dead-letter-v1',
  'fv-idmap-v1',
  'gb-bulletins-pending-',
  'gb-bulletins-returned-',
  'gb-handout-uploads',
  'gb-work-uploads',
];
const waits = name => WAITS.some(each => (each.endsWith('-') ? name.startsWith(each) : name === each));
const asideOf = teacher => `fullvision ${teacher} aside`;

const isEmpty = text => {
  try {
    const held = JSON.parse(text);
    // Of the queue, its own list: every list has an `entries` too.
    return !Object.keys((Array.isArray(held) ? held : (held?.entries ?? held)) ?? {}).length;
  } catch {
    return false;
  }
};
const everyName = () => Array.from({ length: kept.length }, (_, i) => kept.key(i));

function putAside(teacher) {
  const names = everyName().filter(name => waits(name) && !isEmpty(kept.getItem(name)));
  if (!names.length) return;
  shelf.write(names.map(name => ({ space: asideOf(teacher), key: name, value: JSON.stringify(kept.getItem(name)) })));
  names.forEach(name => kept.removeItem(name));
}
function putBack(teacher) {
  const theirs = shelf.read(asideOf(teacher));
  if (!theirs.length) return;
  // What another teacher left goes first, as today's code does it (shared/data-landing.ts, _scopeLocalDataToTeacher). Done
  // there, it would take this too.
  if (before !== teacher) for (const name of everyName()) if (/^gb[-_]/.test(name)) kept.removeItem(name);
  try {
    theirs.forEach(([name, text]) => kept.setItem(name, text));
    kept.setItem('gb-owner', teacher);
    shelf.write([{ space: asideOf(teacher) }]);
  } catch (failure) {
    theirs.forEach(([name]) => kept.removeItem(name)); // or it would be sent now, and put back and sent again another day
    throw failure;
  }
}

const [before, now] = [kept?.getItem('gb-owner'), JSON.parse(g.FullVisionHost?.session() || 'null')?.user?.id];
// With no room for it this throws, and nothing after it runs: the app says it couldn't open, and the work stays where it is.
if (before && before !== now) putAside(before);
try {
  if (kept && now) putBack(now);
} catch (failure) {
  g.reportError(failure); // a full phone: it stays aside
}

/* Read before shared/offline-queue.ts loads, which lets go of some of what it had failed to save as it does. */
const [queue, dead] = ['fv-sync-queue-v1', 'fv-sync-dead-letter-v1'].map(key => kept?.getItem(key));
shelf.outboxAtStart = () => [...JSON.parse(dead || '[]'), ...(JSON.parse(queue || '{}').entries || [])];
