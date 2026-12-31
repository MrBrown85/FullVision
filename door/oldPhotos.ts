// The classes whose photos will soon be deleted: a night after a class is a year unopened, the server clears what its
// students handed in (database/functions/clear-out.sql). Opening one keeps them, so there is no other way to put a line away.
import { fieldsOf, listOf, textOf } from '../data-api/check.ts';
import { wasAnswered } from '../layer/change.ts';
import { formatShortDate } from '../shared/data-utilities.ts';
import { kept, noteChoice } from './changes.ts';
import type { ClassId } from './ids.ts';
import { toClassId } from './ids.ts';
import { layer } from './parts.ts';
import { photosGoing } from './session.ts';

export interface OldPhotos {
  readonly classId: ClassId;
  /** "Photos in Science 8 will be deleted on Dec 17 because the class hasn't been opened for a year. Open it to keep them." */
  readonly words: string;
}

const DAY = 86_400_000;

const WARNED = 30 * DAY;

/** When `fv-clear-out` runs each night on the live database, in UTC: a row in cron.job there, "47 3 * * *".
    database/functions/photos-going.sql has it too. */
const RUNS_AT = [3, 47] as const;

interface Going {
  readonly classId: ClassId;
  /** The last night that leaves them. The next one takes them. */
  readonly goAfter: number;
}

/** What the server said to whoever is signed in. Null: nobody has asked it. */
let said: { readonly whose: ReturnType<typeof layer>; readonly going: readonly Going[] } | null = null;

/** The first run once they are due, and never one that has passed. */
function nightOf(goAfter: number, now: number): Date {
  const from = Math.max(goAfter, now);
  const run = new Date(from).setUTCHours(...RUNS_AT, 0, 0);
  return new Date(run > from ? run : run + DAY);
}

/** The soonest first, without the class now open or any opened since. */
export const readOldPhotos = kept((open: ClassId): readonly OldPhotos[] => {
  const { changes, classes } = layer();
  if (said?.whose !== layer()) return [];
  const [now, opened, listed] = [Date.now(), changes.opened(), classes.read()];
  return said.going
    .flatMap(({ classId, goAfter }) => {
      const name = listed.find(({ id }) => id === classId)?.name;
      if (!name || classId === open || opened.includes(classId) || now < goAfter - WARNED) return [];
      return [{ classId, name, night: nightOf(goAfter, now) }];
    })
    .sort((one, other) => one.night.getTime() - other.night.getTime() || one.name.localeCompare(other.name))
    .map(({ classId, name, night }) => ({
      classId,
      words: `Photos in ${name} will be deleted on ${formatShortDate(night)} because the class hasn't been opened for a year. Open it to keep them.`,
    }));
});

/** Asks once for each sign-in. An answer that fails says nothing, and with no answer it is asked again the next time. */
export async function lookForOldPhotos(): Promise<void> {
  const whose = layer();
  if (said?.whose === whose) return;
  said = { whose, going: [] };
  try {
    const going = listOf(await photosGoing()).map(row => {
      const { class: id, goAfter } = fieldsOf(row);
      return { classId: toClassId(id), goAfter: Date.parse(textOf(goAfter)) };
    });
    said = { whose, going };
    noteChoice();
  } catch (failure) {
    if (!wasAnswered(failure)) said = null;
  }
}
