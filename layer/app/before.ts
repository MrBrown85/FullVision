// The saves the app had waiting when it was updated to the new database, kept until today's tables have each. Today's outbox
// sends them, but lets go of one refused twice.
import type { Before } from '../before.ts';
import type { TeacherId } from '../ids.ts';
import { row, shelf } from './shelf.ts';

/** One in today's outbox (shared/offline-queue.ts). */
interface Save {
  readonly id: string;
  readonly owner?: string | null;
  readonly endpoint: string;
  readonly payload?: Readonly<Record<string, unknown>> | null;
}

/** Only says which class was looked at. */
const SAVES_NOTHING = 'note_course_opened';

/** Goes with the account at Sign Out (browser-store.ts, forgetAccount). */
const spaceOf = (teacher: TeacherId): string => `fullvision ${teacher} from before`;

/** The writes to one cell, each of which takes the place of the one before it (offline-queue.ts, COALESCE_ENDPOINTS). Any
    other may add something of its own: two bulletins name the same class, and two photos the same student and work. */
const TAKES_THE_PLACE = new Set([
  'upsert_score',
  'upsert_tag_score',
  'upsert_rubric_score',
  'set_score_status',
  'save_score_comment',
  'save_score_report_note',
  'set_rubric_printed',
  'save_markup',
]);
const NAMES_A_RECORD = /^p_(.+_)?ids?$/;
/** What a write leaves as it was by sending null, or not naming it (migrations/baseline/30-functions.sql). Any other null
    clears. */
const LEFT_ALONE_BY_NULL: Readonly<Record<string, readonly string[]>> = {
  upsert_score: ['p_out_of'],
  upsert_tag_score: ['p_comment'],
  upsert_rubric_score: ['p_comment', 'p_beyond', 'p_own_comment'],
};

/** Whether the newer is about the same records and leaves nothing as it was that the older set. */
function replaces(newer: Save, older: Save): boolean {
  if (newer.endpoint !== older.endpoint || !TAKES_THE_PLACE.has(older.endpoint)) return false;
  const [now, then] = [newer.payload ?? {}, older.payload ?? {}];
  const isNull = (value: unknown): boolean => (value ?? null) === null;
  // A score cleared takes its own total with it.
  const leftAlone =
    newer.endpoint === 'upsert_score' && isNull(now['p_value']) ? [] : LEFT_ALONE_BY_NULL[older.endpoint];
  return (
    Object.keys(then).every(name => !NAMES_A_RECORD.test(name) || now[name] === then[name]) &&
    !leftAlone?.some(name => isNull(now[name]) && !isNull(then[name]))
  );
}

export function openBefore(teacher: TeacherId): Before {
  const space = spaceOf(teacher);
  const kept = new Map(shelf().read<Save>(space));
  const theirs = shelf()
    .outboxAtStart<Save>()
    .filter(({ owner, endpoint }) => (!owner || owner === teacher) && endpoint !== SAVES_NOTHING);
  for (const save of theirs) kept.set(save.id, save);
  try {
    shelf().write(theirs.map(save => row(space, save.id, save)));
  } catch (error) {
    reportError(error); // a full phone: today's outbox still has them, and this goes by what is in memory
  }

  function drop(gone: readonly Save[]): void {
    for (const { id } of gone) kept.delete(id);
    shelf().write(gone.map(({ id }) => ({ space, key: id })));
  }

  return {
    left: () => [...kept.keys()],
    taken(id) {
      const save = kept.get(id);
      if (!save) return;
      const all = [...kept.values()]; // in the order they were made
      drop([...all.slice(0, all.indexOf(save)).filter(each => replaces(save, each)), save]);
    },
  };
}
