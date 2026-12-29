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

function putAside(teacher) {
  const names = Array.from({ length: kept.length }, (_, i) => kept.key(i)).filter(waits);
  shelf.write(names.map(name => ({ space: asideOf(teacher), key: name, value: JSON.stringify(kept.getItem(name)) })));
  names.forEach(name => kept.removeItem(name));
}
function putBack(teacher) {
  const theirs = shelf.read(asideOf(teacher));
  if (!theirs.length) return;
  try {
    theirs.forEach(([name, text]) => kept.setItem(name, text));
    shelf.write([{ space: asideOf(teacher) }]);
  } catch (failure) {
    theirs.forEach(([name]) => kept.removeItem(name)); // or it would be sent now, and put back and sent again another day
    throw failure;
  }
}

const [before, now] = [kept?.getItem('gb-owner'), JSON.parse(g.FullVisionHost?.session() || 'null')?.user?.id];
try {
  if (before && before !== now) putAside(before);
  if (kept && now) putBack(now);
} catch (failure) {
  g.reportError(failure); // a full phone. What couldn't be put aside, today's code throws away as it always has
}

/* Read before shared/offline-queue.ts loads, which lets go of some of what it had failed to save as it does. */
const [queue, dead] = ['fv-sync-queue-v1', 'fv-sync-dead-letter-v1'].map(key => kept?.getItem(key));
shelf.outboxAtStart = () => [...JSON.parse(dead || '[]'), ...(JSON.parse(queue || '{}').entries || [])];
