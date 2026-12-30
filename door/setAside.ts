// What a teacher hasn't finished or sent, kept through Demo Mode, which clears this device as it opens and again as it is
// left. It is put by under its teacher's own name, where the demo doesn't look, and is back in its place when that teacher is
// next here. Changes the new layer has yet to send need none of this: they are in the teacher's own store already.
import type { TeacherId } from '../layer/ids.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { startDemoMode } from '../shared/sign-in.ts';
import { dropHere, keepHere, readHere } from './device.ts';

/** How the name of each begins. The last six are today's app's own, from before the switch. */
const UNFINISHED = [
  'gb-bulletins-draft-',
  'gb-reflection-draft-',
  'gb-new-class',
  'gb-bulletins-pending-',
  'gb-bulletins-returned-',
  'gb-handout-uploads',
  'gb-work-uploads',
  'gb-quiz-unsent-',
  'gb-quiz-pictures-',
];

/** Named by the class they are of, which says whose they are whoever was here last. */
const OF_A_CLASS = ['fv-cards-printed-'];

/** Where one teacher's is put by, or what is of a class. */
const asideOf = (whose: TeacherId | 'class'): string => `fullvision ${whose} aside `;

const namesFrom = (starts: readonly string[]): readonly string[] =>
  // oxlint-disable-next-line no-restricted-globals -- what device.ts keeps, found by how its name begins
  Object.keys(localStorage).filter(name => starts.some(start => name.startsWith(start)));

/** Turns Demo Mode on. False when the teacher was asked, and would rather keep what is on this device. */
export function openKeeping(asks: boolean): boolean {
  // Whose everything here is (shared/data-landing.ts). In the demo, what is here is the demo's.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the id of the last sign-in here
  const owner = inDemoMode() ? null : (readHere('gb-owner') as TeacherId | null);
  const put = (whose: TeacherId | 'class', starts: readonly string[]) =>
    namesFrom(starts).map(name => [asideOf(whose) + name, readHere(name) ?? ''] as const);
  const own = [...(owner ? put(owner, UNFINISHED) : []), ...(inDemoMode() ? [] : put('class', OF_A_CLASS))];
  if (!startDemoMode({ confirm: asks && 'always' })) return false;
  for (const [name, words] of own) keepHere(name, words);
  return true;
}

function back(aside: string, name: string): void {
  const words = readHere(aside + name);
  if (words === null || readHere(name) !== null) return;
  keepHere(name, words);
  if (readHere(name) === words) dropHere(aside + name); // there may have been no room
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
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the id of the last sign-in here
  const last = readHere('gb-owner') as TeacherId | null;
  if (!last) return;
  const name = (last === teacherId ? '' : asideOf(last)) + 'gb-new-class';
  if (half && readHere(name) === null) keepHere(name, JSON.stringify(half));
}
