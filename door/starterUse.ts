// How often each of the teacher's sentence starters has begun an observation, in every class. The server counts, so the
// answer comes after it is first wanted, and what is written here meanwhile is added to it.
import { noteChoice } from './changes.ts';
import type { StarterId } from './ids.ts';
import { layer } from './parts.ts';

let counts: Readonly<Record<string, number>> = {};
/** Whose they are: another teacher's are asked for afresh. */
let of: unknown;

function ask(): void {
  const { own, teacher } = layer();
  if (!own || of === teacher) return;
  of = teacher;
  counts = {};
  own.uses().then(
    came => {
      if (of !== teacher) return;
      counts = came;
      noteChoice();
    },
    () => (of = undefined), // asked again the next time
  );
}

export function usesOf(id: StarterId): number {
  ask();
  return counts[id] ?? 0;
}

export function noteUse(id: StarterId): void {
  counts = { ...counts, [id]: usesOf(id) + 1 };
}
