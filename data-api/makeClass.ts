// Making a class: New Class's and Duplicate Class's. The class goes to the server first, as today's New Class sends it, and
// what fills it is saved under the id the server gives. A class the server names late, or not at all for now, is filled
// under this device's own id, which the outbox changes to the server's before it sends anything.
import { may } from './access.ts';
import { fieldsOf } from './check.ts';
import type { ClassId } from './ids.ts';
import { toClassId } from './ids.ts';
import './layer.ts';
import { _clearCourseLocalState, createCourse, updateCourse } from '../shared/data-courses-terms.ts';
import { getLearningMap, saveLearningMap } from '../shared/data-learning-map.ts';
import { hasPendingLocalCid } from '../shared/data-pending-ids.ts';
import { _writesEnabled } from '../shared/data-server-calls.ts';
import { isSupabaseDegraded } from '../shared/data-sync-status.ts';
import { COURSES } from '../shared/data.ts';
import { isDemo } from './open.ts';
import { isOffline, keepUnsaved } from './saving.ts';

/** 'competencies not saved': the class is made. The others: none is. */
export type NewClassProblem =
  'needs connection' | 'not allowed' | 'not loaded' | 'blank name' | 'terms' | 'not made' | 'competencies not saved';

/** How it went. With a `classId` the class exists: open it whatever `why` says, and `finishClass` sends what is owed. */
export interface NewClassAnswer {
  readonly classId: ClassId | null;
  /** Null: all of it is saved, or is on its way as the sync dot says. */
  readonly why: NewClassProblem | null;
}

export const refusedClass = (why: NewClassProblem): NewClassAnswer => ({ classId: null, why });

/** A class not sent yet is easily lost, so none is made without a connection. Demo Mode has no server to reach. */
export const needsConnection = (): boolean => !isDemo() && (Boolean(isSupabaseDegraded()) || isOffline());

const NAMED_BY = 10_000;
const SAVED_BY = 15_000;
const LOOK_EVERY = 75;
const wait = (ms: number): Promise<void> => new Promise(done => setTimeout(done, ms));

const serverIdOf = (localId: string): string | undefined =>
  Object.entries(fieldsOf(COURSES)).find(
    ([id, row]) => id !== localId && fieldsOf(row)['__pendingLocalId'] === localId,
  )?.[0];

/** The server's id for it. Null when it has none yet (10 seconds at most), was refused, or there is no server. */
async function namedByServer(localId: string): Promise<string | null> {
  const end = Date.now() + NAMED_BY;
  while (Date.now() < end) {
    const named = serverIdOf(localId);
    if (named) return named;
    if (!hasPendingLocalCid(localId)) return null;
    await wait(LOOK_EVERY);
  }
  return null;
}

/** False only when the server refused it. One still on its way after 15 seconds is the outbox's to finish. */
const isSaved = (sent: Promise<unknown>): Promise<boolean> =>
  Promise.race([sent.then(answer => answer !== false), wait(SAVED_BY).then(() => true)]);

type NewClass = Parameters<typeof createCourse>[0];
type MapSaver = (id: string) => Promise<unknown>;

/** Saves this map to the class it is told, once that has its id. */
export const mapSaver =
  (map: Parameters<typeof saveLearningMap>[1]): MapSaver =>
  id =>
    Promise.resolve(saveLearningMap(id, map));

/** What fills a new class once it has its id. */
interface Filling {
  /** Its settings and its categories. */
  readonly save: (id: string) => void;
  /** Its competencies: `mapSaver`. Null for none. */
  readonly saveMap: MapSaver | null;
  /** The BC courses it teaches. */
  readonly courses: readonly string[];
}

/** Sends what is not on the server yet of the competencies. */
async function sendMap(classId: ClassId, saveMap: MapSaver): Promise<NewClassAnswer> {
  const isSent = await isSaved(saveMap(classId));
  return { classId, why: isSent ? null : 'competencies not saved' };
}

/** The same class, never a second one. Rows the server took go again under its own ids. */
const finishClass = (classId: ClassId): Promise<NewClassAnswer> => sendMap(classId, mapSaver(getLearningMap(classId)));

export async function makeClass(row: NewClass, { save, saveMap, courses }: Filling): Promise<NewClassAnswer> {
  const localId = createCourse(row).id;
  // Leaving now would leave the class empty, so it asks first.
  keepUnsaved(`new-class|${localId}`, true);
  try {
    const named = await namedByServer(localId);
    const isWaiting = hasPendingLocalCid(localId);
    if (!named && !isWaiting && _writesEnabled()) {
      _clearCourseLocalState(localId);
      return refusedClass('not made');
    }
    const id = named ?? serverIdOf(localId) ?? localId;
    const classId = toClassId(id);
    save(id);
    if (courses.length) updateCourse(id, { curriculumTags: [...courses] });
    return saveMap ? await sendMap(classId, saveMap) : { classId, why: null };
  } finally {
    keepUnsaved(`new-class|${localId}`, false);
  }
}

/** Classes on their way, and those whose competencies the server refused, by what was asked for. */
const making = new Map<string, Promise<NewClassAnswer>>();
const unfinished = new Map<string, ClassId>();

/** Asked for again while it is on its way, it is the same class. After 'competencies not saved', that class is finished. */
export function makeOnce(asked: string, make: () => Promise<NewClassAnswer>): Promise<NewClassAnswer> {
  const isUnderWay = making.get(asked);
  if (isUnderWay) return isUnderWay;
  const half = unfinished.get(asked);
  const made = (half && may(half, 'manage') ? finishClass(half) : make())
    .then(answer => {
      if (answer.classId && answer.why) unfinished.set(asked, answer.classId);
      else unfinished.delete(asked);
      return answer;
    })
    .finally(() => making.delete(asked));
  making.set(asked, made);
  return made;
}
