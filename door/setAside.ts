// What a teacher hasn't finished or sent, kept through Demo Mode, which clears this device as it opens and again as it is
// left, and while someone else is signed in. It is put by under its teacher's own name, where nothing else looks, and is back
// in its place when that teacher is next here. Changes the new layer has yet to send need none of this: they are in the teacher's own store already.
import type { TeacherId } from '../layer/ids.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { startDemoMode } from '../shared/sign-in.ts';
import { UNFINISHED } from '../shared/unfinished.ts';
import { dropHere, keepHere, readHere } from './device.ts';

/** Named by the class they are of, which says whose they are whoever was here last. */
const OF_A_CLASS = ['fv-cards-printed-'];

/** Where one teacher's is put by, or what is of a class. */
const asideOf = (whose: TeacherId | 'class'): string => `fullvision ${whose} aside `;

const namesFrom = (starts: readonly string[]): readonly string[] =>
  // oxlint-disable-next-line no-restricted-globals -- what device.ts keeps, found by how its name begins
  Array.from(localStorage, (_, at) => localStorage.key(at) ?? '').filter(name =>
    starts.some(start => name.startsWith(start)),
  );

/** The last teacher signed in here, whose everything here is (shared/data-landing.ts). */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the id of the last sign-in here
const lastHere = (): TeacherId | null => readHere('gb-owner') as TeacherId | null;

type Kept = readonly (readonly [name: string, words: string])[];
const copied = (whose: TeacherId | 'class', starts: readonly string[]): Kept =>
  namesFrom(starts).map(name => [asideOf(whose) + name, readHere(name) ?? '']);
export const putBy = (kept: Kept): void => {
  for (const [name, words] of kept) keepHere(name, words);
};

/** Turns Demo Mode on. False when the teacher was asked, and would rather keep what is on this device. */
export function openKeeping(asks: boolean): boolean {
  const owner = inDemoMode() ? null : lastHere(); // in the demo, what is here is the demo's
  const own = [...(owner ? copied(owner, UNFINISHED) : []), ...(inDemoMode() ? [] : copied('class', OF_A_CLASS))];
  if (!startDemoMode({ confirm: asks && 'always' })) return false;
  putBy(own);
  return true;
}

function back(aside: string, name: string): void {
  const words = readHere(aside + name);
  if (words === null || readHere(name) !== null) return;
  keepHere(name, words);
  if (readHere(name) === words) dropHere(aside + name); // there may have been no room
}

/** What the last teacher here left, now that someone else is: to `putBy` once their place is cleared, which makes the room. */
export function leftByAnother(teacherId: TeacherId): Kept {
  const last = lastHere();
  return last && last !== teacherId ? [...copied(last, UNFINISHED), ...copied('class', OF_A_CLASS)] : [];
}

/** This teacher is here again. One whose place has been taken since stays put by. */
export function putBack(teacherId: TeacherId): void {
  const aside = asideOf(teacherId);
  for (const kept of namesFrom([aside])) back(aside, kept.slice(aside.length));
}

/** Where what is of a class is put by. Only a page of that class reads it, and drops it once the server has it. */
export const asideOfClass = (name: string): string => asideOf('class') + name;

/** A class half made before the update, under a name that said nobody's: it was the last teacher's here. It goes to them,
    and with nobody known it goes, as the next one here would be shown it. */
export function takeOldNewClass(teacherId: TeacherId): void {
  const half = readHere('fv-new-class');
  if (half === null) return;
  dropHere('fv-new-class');
  const last = lastHere();
  if (!last) return;
  const name = (last === teacherId ? '' : asideOf(last)) + 'gb-new-class';
  if (half && readHere(name) === null) keepHere(name, JSON.stringify(half));
}
