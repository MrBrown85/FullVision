// The saves the app had waiting when it was updated to the new database, kept until today's tables have each. Today's outbox
// sends them, but lets go of one refused twice, and they will all be refused once those tables are locked.
import type { Before } from '../before.ts';
import type { TeacherId } from '../ids.ts';
import { row, shelf } from './shelf.ts';

/** One in today's outbox (shared/offline-queue.ts). */
interface Save {
  readonly id: string;
  readonly owner?: string | null;
  /** The record it is about. */
  readonly key?: string | null;
  readonly endpoint: string;
  readonly payload?: Readonly<Record<string, unknown>> | null;
}

/** Only says which class was looked at. */
const SAVES_NOTHING = 'note_course_opened';

/** Goes with the account at Sign Out (browser-store.ts, forgetAccount). */
const spaceOf = (teacher: TeacherId): string => `fullvision ${teacher} from before`;

/** Whether the newer sets all that the older does. */
const replaces = (newer: Save, older: Save): boolean =>
  newer !== older &&
  Boolean(newer.key) &&
  newer.key === older.key &&
  newer.endpoint === older.endpoint &&
  Object.keys(older.payload ?? {}).every(field => field in (newer.payload ?? {}));

export function openBefore(teacher: TeacherId): Before {
  const space = spaceOf(teacher);
  const kept = new Map(shelf().read<Save>(space));
  const { refused, waiting } = shelf().outboxAtStart<Save>();
  const theirs = [...refused, ...waiting].filter(
    ({ owner, endpoint }) => (!owner || owner === teacher) && endpoint !== SAVES_NOTHING,
  );
  for (const save of theirs) kept.set(save.id, save);

  function drop(gone: readonly Save[]): void {
    for (const { id } of gone) kept.delete(id);
    shelf().write(gone.map(({ id }) => ({ space, key: id })));
  }
  shelf().write(theirs.map(save => row(space, save.id, save)));
  drop(refused.filter(old => waiting.some(save => replaces(save, old))));

  return {
    left: () => [...kept.keys()],
    taken(id) {
      const save = kept.get(id);
      if (save) drop([...kept.values()].filter(each => each === save || (isOlder(each, save) && replaces(save, each))));
    },
  };

  /** They are kept in the order they were made. */
  function isOlder(one: Save, other: Save): boolean {
    const ids = [...kept.keys()];
    return ids.indexOf(one.id) < ids.indexOf(other.id);
  }
}
