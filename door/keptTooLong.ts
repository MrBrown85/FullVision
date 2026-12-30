// What a teacher left on this device and never came back for. It goes once they haven't been signed in here for 30 days
// (docs/decisions/2026-12-30-kept-work-goes-after-30-days.md): saves, photos, words half written, and the marks the new
// layer has yet to send. The days count from the first one they were found not signed in, so a sign-in that ends while
// FullVision is closed leaves them all 30 to come back in. What is nobody's counts from the day it was first seen.
import { forgetAccount } from '../layer/browser-store.ts';
import type { TeacherId } from '../layer/ids.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { v2Queue } from '../shared/offline-queue.ts';
import { PhotoQueue } from '../shared/photo-queue.ts';
import { ASIDE } from '../shared/unfinished.ts';
import { dropHere, keepHere, readHere } from './device.ts';
import { savedTeacher } from './session.ts';
import { IN_PLACE, isHereNow, lastHere, awaySince, namesFrom } from './setAside.ts';

const DAYS_KEPT = 30;
const DAY = 24 * 3_600_000;
const NOBODY = 'nobody';
type Whose = TeacherId | typeof NOBODY;

const TEACHERS = /^(?:fullvision |fv-outbox-aside-)([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})/;

/** The day it is, where this device is. Null unless the site's own clock says the same, to within a day: a device whose
    clock is wrong notes nothing and deletes nothing, and so does one with no internet. So does the iPhone app, which has no
    such file to ask: a teacher whose sign-in ended there is still the one signed in, until they sign out. */
async function knownDay(): Promise<string | null> {
  // oxlint-disable-next-line no-restricted-globals -- no data: only the clock of the site this page came from
  const answer = await fetch('/sw.js', { method: 'HEAD', cache: 'no-store' }).catch(() => null);
  // Netlify's date is now, however old its own copy of the file is: the answer's age isn't to be added.
  const [said, here] = [Date.parse(answer?.headers.get('date') ?? ''), Date.now()];
  return Math.abs(said - here) < DAY ? new Intl.DateTimeFormat('sv-SE').format(here) : null;
}
const daysFrom = (from: string, to: string): number => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

const isSignedIn = (whose: Whose): boolean => savedTeacher()?.id === whose;
/** Whose what is in its own place is, with nobody signed in. */
const inPlace = (): Whose => lastHere() ?? NOBODY;

async function databases(): Promise<readonly string[]> {
  // oxlint-disable-next-line eslint/no-restricted-globals -- only their names, which say whose each is
  return (await indexedDB.databases().catch(() => [])).map(({ name }) => name ?? '');
}

/** Everyone something is kept for here, but whoever is signed in. */
async function whoLeft(): Promise<readonly Whose[]> {
  await v2Queue.ready();
  const names = [...namesFrom(['fullvision ', ASIDE]), ...(await databases())];
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the id is a teacher's: each name is made of one
  const named = names.flatMap(name => (TEACHERS.exec(name)?.[1] as TeacherId | undefined) ?? []);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- each is a teacher's id, as the queues keep them
  const owners = [...v2Queue.owners(), ...(await PhotoQueue.owners())] as readonly (TeacherId | null)[];
  const isNobodys = owners.includes(null) || namesFrom([`${ASIDE}${NOBODY}`, 'fullvision class aside ']).length;
  const left = savedTeacher() ? [] : namesFrom(IN_PLACE).map(inPlace);
  const all = [...named, ...owners.flatMap(owner => owner ?? []), ...left, ...(isNobodys ? ([NOBODY] as const) : [])];
  return [...new Set(all)].filter(whose => !isSignedIn(whose));
}

/** Everything kept for them, and last the day they were first away, so what fails is tried again. */
async function forget(whose: Whose): Promise<void> {
  const owner = whose === NOBODY ? null : whose;
  const own = namesFrom([`fullvision ${whose} `, ASIDE + whose, ...(owner ? [] : ['fullvision class aside '])]);
  const left = !savedTeacher() && inPlace() === whose ? [...namesFrom(IN_PLACE), 'gb-owner'] : [];
  for (const name of [...own, ...left]) if (name !== awaySince(whose)) dropHere(name);
  // With a teacher signed in, what says no owner is theirs to send.
  if (owner !== null || !savedTeacher()) {
    v2Queue.forget(owner);
    await PhotoQueue.forget(owner);
  }
  if (owner && !isSignedIn(owner)) await forgetAccount(owner);
  dropHere(awaySince(whose));
}

/** As FullVision opens, and again while it stays open: deletes what has waited too long for whoever isn't signed in. */
export async function letOldWorkGo(): Promise<void> {
  if (inDemoMode()) return;
  const teacher = savedTeacher();
  if (teacher) isHereNow(teacher.id);
  const day = await knownDay();
  if (!day || inDemoMode()) return;
  const left = await whoLeft();
  // Its days were of something that has gone: what is found next has its own.
  if (!left.includes(NOBODY)) dropHere(awaySince(NOBODY));
  for (const whose of left) {
    const since = readHere(awaySince(whose));
    if (isSignedIn(whose)) continue; // since this began
    if (!since) keepHere(awaySince(whose), day);
    else if (daysFrom(since, day) > DAYS_KEPT) await forget(whose);
  }
}
