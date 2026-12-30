// What a teacher hasn't finished or sent, kept through Demo Mode, which clears this device as it opens and again as it is
// left. It is put by under its teacher's own name, where the demo doesn't look, and is back in its place when that teacher is
// next here. Changes the new layer has yet to send need none of this: they are in the teacher's own store already.
import type { TeacherId } from '../layer/ids.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { startDemoMode } from '../shared/sign-in.ts';
import { keepHere, readHere } from './device.ts';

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

const asideOf = (teacherId: TeacherId): string => `fullvision ${teacherId} aside `;

const namesFrom = (starts: readonly string[]): readonly string[] =>
  // oxlint-disable-next-line no-restricted-globals -- what device.ts keeps, found by how its name begins
  Object.keys(localStorage).filter(name => starts.some(start => name.startsWith(start)));

/** Turns Demo Mode on. False when the teacher was asked, and would rather keep what is on this device. */
export function openKeeping(asks: boolean): boolean {
  // Whose everything here is (shared/data-landing.ts). In the demo, what is here is the demo's.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the id of the last sign-in here
  const owner = inDemoMode() ? null : (readHere('gb-owner') as TeacherId | null);
  const own = owner ? namesFrom(UNFINISHED).map(name => [asideOf(owner) + name, readHere(name) ?? ''] as const) : [];
  if (!startDemoMode({ confirm: asks })) return false;
  for (const [name, words] of own) keepHere(name, words);
  return true;
}

/** This teacher is here again. One whose place has been taken since stays put by. */
export function putBack(teacherId: TeacherId): void {
  const aside = asideOf(teacherId);
  for (const kept of namesFrom([aside])) {
    const [name, words] = [kept.slice(aside.length), readHere(kept) ?? ''];
    if (readHere(name) !== null) continue;
    keepHere(name, words);
    // oxlint-disable-next-line no-restricted-globals -- only once it is back: there may have been no room
    if (readHere(name) === words) localStorage.removeItem(kept);
  }
}
