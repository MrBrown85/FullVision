// @ts-check
/* outbox-aside.ts — whose the outbox's saves are, and where one teacher's wait while another is signed in
   (shared/offline-queue.ts, Owner). A save made after the sign-in has ended is still its teacher's: the last one signed in
   here. When someone else signs in, it leaves the outbox for a place of its teacher's own on this device, unseen, unsent
   and uncounted, and comes back at that teacher's next sign-in. Another's Sign Out leaves it (shared/supabase.ts). */

const LAST = 'fv-outbox-teacher'; // the teacher signed in here last
const ASIDE = 'fv-outbox-aside-'; // then whose they are; NOBODY when nothing here says
const NOBODY = 'nobody';
const IDS = 'fv-idmap-v1'; // the creates that wait, with the local ids what waits behind them names (data-pending-ids.ts)

type Ids = Record<string, Record<string, { entryId?: string }>>;
interface Aside {
  entries: QueueEntry[];
  dead: QueueEntry[];
  ids: Ids;
}

function _kept<T>(key: string, none: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) || 'null') as T) || none;
  } catch (e) {
    return none;
  }
}

/** Before the app reads this device's classes, they are the last teacher's (data-landing.ts): for saves made before LAST. */
const hadClasses = teacherIn('gb-owner');

function teacherIn(key: string): string | null {
  try {
    const id = localStorage.getItem(key) || '';
    return /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id) ? id : null;
  } catch (e) {
    return null; // no storage: nothing says
  }
}

export const lastTeacher = (): string | null => teacherIn(LAST) || hadClasses;
function signedInHere(teacher: string): void {
  try {
    if (localStorage.getItem(LAST) !== teacher) localStorage.setItem(LAST, teacher);
  } catch (e) {
    /* no room */
  }
}

/** Sign Out takes this device's data with it, but not what another teacher has yet to send. */
export const isAside = (key: string): boolean => key.startsWith(ASIDE);

const added = (some: QueueEntry[], more: QueueEntry[]): QueueEntry[] => [
  ...some,
  ...more.filter(({ id }) => !some.some(each => each.id === id)),
];

/** The waiting creates of these entries, taken out of `all`. */
function idsOf(all: Ids, entries: QueueEntry[]): Ids {
  const own = new Set(entries.map(({ id }) => id));
  const out: Ids = {};
  for (const [cid, recs] of Object.entries(all))
    for (const [key, rec] of Object.entries(recs)) {
      if (!own.has(rec.entryId || '')) continue;
      (out[cid] ||= {})[key] = rec;
      delete recs[key];
      if (!Object.keys(recs).length) delete all[cid];
    }
  return out;
}
function withIds(all: Ids, more: Ids): Ids {
  for (const [cid, recs] of Object.entries(more)) all[cid] = { ...recs, ...all[cid] };
  return all;
}
function keepIds(all: Ids): void {
  if (Object.keys(all).length) localStorage.setItem(IDS, JSON.stringify(all));
  else localStorage.removeItem(IDS);
}

/** Puts one teacher's away. False when this device has no room: they stay in the outbox, where they aren't sent either. */
function putAside(teacher: string | null, entries: QueueEntry[], dead: QueueEntry[]): boolean {
  const key = ASIDE + (teacher || NOBODY);
  const had = _kept<Aside>(key, { entries: [], dead: [], ids: {} });
  const all = _kept<Ids>(IDS, {});
  const ids = withIds(idsOf(all, entries), had.ids);
  const now: Aside = { entries: added(had.entries, entries), dead: added(had.dead, dead), ids };
  try {
    localStorage.setItem(key, JSON.stringify(now));
    keepIds(all);
    for (const { id } of [...entries, ...dead]) cameBack.delete(id);
    return true;
  } catch (e) {
    return false;
  }
}

/** This teacher's, to go back into the outbox. They stay here too until `letGo`. */
function broughtBack(teacher: string): Aside | null {
  const own = _kept<Aside | null>(ASIDE + teacher, null);
  if (!own) return null;
  try {
    keepIds(withIds(_kept<Ids>(IDS, {}), own.ids));
  } catch (e) {
    return null; // no room: at the next sign-in
  }
  return own;
}
const letGo = (teacher: string): void => localStorage.removeItem(ASIDE + teacher);

/** Back in the outbox since this page loaded. When the device could not store that, they are still aside as well, and this
    page has them already. */
const cameBack = new Set<string>();

interface Sorted {
  readonly entries: QueueEntry[];
  readonly dead: QueueEntry[];
  /** To be told once the outbox has them stored. */
  readonly stored: () => void;
}

/** What the outbox is to hold now that this teacher is signed in: another's put aside, unless it `stays` for now, and this
    one's back, ahead of what was made since. One with no owner is its own tab's teacher's, else the last teacher's here.
    Null when nothing changes. */
export function sortedFor(
  teacher: string,
  entries: QueueEntry[],
  dead: QueueEntry[],
  stays: (entry: QueueEntry, isFailed: boolean) => boolean,
): Sorted | null {
  const all = [...entries, ...dead];
  const unnamed = all.filter(({ owner }) => owner === null);
  for (const each of unnamed)
    each.owner = all.find(({ owner, tab }) => owner && tab && tab === each.tab)?.owner || lastTeacher();
  signedInHere(teacher);

  const [waits, failed] = [entries.filter(e => !stays(e, false)), dead.filter(e => !stays(e, true))];
  const gone = new Set<string>();
  for (const whose of new Set([...waits, ...failed].map(({ owner }) => owner))) {
    const own = [waits, failed].map(some => some.filter(({ owner }) => owner === whose));
    if (putAside(whose, own[0], own[1])) own.flat().forEach(({ id }) => gone.add(id));
  }

  const back = broughtBack(teacher);
  if (!back && !gone.size && !unnamed.length) return null;
  const isNew = ({ id }: QueueEntry) => !cameBack.has(id) && !all.some(each => each.id === id);
  const isLeft = ({ id }: QueueEntry) => !gone.has(id);
  const own = (back?.entries || []).filter(isNew).map(entry => ({ ...entry, sent_at: undefined }));
  const ownDead = (back?.dead || []).filter(isNew);
  for (const { id } of [...own, ...ownDead]) cameBack.add(id);
  return {
    entries: [...own, ...entries.filter(isLeft)],
    dead: [...ownDead, ...dead.filter(isLeft)],
    stored: () => back && letGo(teacher),
  };
}
