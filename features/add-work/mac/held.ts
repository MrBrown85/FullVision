// Add Work while it is open in the Mac app: its files, their pages and what became of them, kept in the app's engine. The Mac
// says what was dropped or pressed, and shows what the page rules answer. Nothing outlives the page
// but work the server refused (kept.ts).
import { lookForWorkIn } from '../../../data-api/addWork.ts';
import { noteChoice, onChange } from '../../../data-api/changes.ts';
import { letPagesGo } from '../../../data-api/madePages.ts';
import type { SameWork, WorkPlace } from '../../../data-api/sameAssessment.ts';
import { readOtherClass } from '../../../data-api/sameAssessment.ts';
import { keepUnsaved } from '../../../data-api/saving.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { WorkPage } from '../../../data-api/workPages.ts';
import type { BeingRead } from '../model/page.ts';
import { readAddWork } from '../model/page.ts';
import type { Pile } from '../model/pile.ts';
import { NO_FILES, studentNamed } from '../model/pile.ts';
import type { Adding } from '../model/run.ts';
import { lookedAgain, NOT_RUN, runNamed } from '../model/run.ts';
import { secondClassOff, secondClassOn } from '../model/twoClasses.ts';
import { noticed } from '../model/where.ts';
import type { HeldScan } from './scanHeld.ts';
import { jobsClosed, jobsOpened } from './jobs.ts';
import { keptBrought, keptFollowed } from './kept.ts';

/** A file to read. */
export interface Reading {
  readonly id: string;
  /** The app's own name for it. */
  readonly key: string;
  readonly name: string;
  readonly studentId: StudentId | null;
}

export interface Held {
  readonly first: WorkPlace;
  readonly second: WorkPlace | null;
  /** The other class, while it is being read. */
  readonly wanted: SameWork | null;
  readonly twoSaid: string;
  readonly adding: Adding;
  readonly pages: ReadonlyMap<string, readonly WorkPage[]>;
  readonly queue: readonly Reading[];
  /** How many of the page's own have been read since it last had none. */
  readonly read: number;
  /** A folder is being looked through. */
  readonly isLooking: boolean;
  /** What was left out of the last files. */
  readonly said: string;
  readonly isRunning: boolean;
  readonly scan: HeldScan | null;
}

let held: Held | null = null;
let stop: (() => void) | null = null;
let lookedAt = new Set<string>();

export const heldWork = (): Held | null => held;
export const placesOf = ({ first, second }: Held): readonly WorkPlace[] => (second ? [first, second] : [first]);

export function beingReadOf({ queue, read, isLooking, wanted }: Held): BeingRead {
  const own = queue.filter(({ studentId }) => !studentId).length;
  return {
    done: read,
    all: own && read + own,
    studentIds: queue.flatMap(({ studentId }) => studentId ?? []),
    isLooking,
    className: wanted?.className ?? '',
  };
}

/** Pages of files that have gone are let go of: a class's worth is large. Those that went to the server are its own, and
 * those just read are not on the page yet. */
function tidied(was: Held, now: Held): Held {
  const idsOf = ({ adding }: Held) => new Set(adding.pile.files.map(({ id }) => id));
  const [before, here] = [idsOf(was), idsOf(now)];
  const gone = [...now.pages].filter(([id]) => before.has(id) && !here.has(id));
  if (!gone.length) return now;
  const sent = new Set(was.adding.run.tries.flatMap(({ fileIds }) => fileIds));
  // Taken as they were sent: none of these was taken off by the teacher.
  const isIn = now.adding.run.added !== was.adding.run.added;
  if (!isIn) letPagesGo(gone.filter(([id]) => !sent.has(id)).flatMap(([, pages]) => pages));
  const left = new Set(gone.map(([id]) => id));
  return { ...now, pages: new Map([...now.pages].filter(([id]) => !left.has(id))) };
}

/** Changes what is held, and tells the screen. */
export function changeWork(next: (now: Held) => Partial<Held>): void {
  if (!held) return;
  const was = held.adding;
  held = tidied(held, { ...held, ...next(held) });
  keptFollowed(was, held.adding);
  const { loses } = readAddWork(placesOf(held), held.adding, beingReadOf(held));
  keepUnsaved('add work', loses !== '' || held.isRunning || held.queue.length > 0 || held.scan !== null);
  noteChoice();
}

export const changeAdding = (next: (was: Adding) => Adding): void =>
  changeWork(({ adding }) => ({ adding: next(adding) }));

export const changePile = (next: (pile: Pile) => Pile): void =>
  changeWork(now => ({ adding: { ...now.adding, pile: noticed(placesOf(now), next(now.adding.pile)) } }));

/** Work kept from before, once there are students to put it on. */
function lookForKept(): void {
  const now = held;
  if (!now || readAddWork(placesOf(now), now.adding, beingReadOf(now)).nobody) return;
  keptBrought(placesOf(now), lookedAt, (id, pages, next) => {
    // Another Add Work may be open by now.
    if (held?.first !== now.first) return;
    changeWork(({ adding, pages: had }) => ({ adding: next(adding), pages: new Map(had).set(id, pages) }));
  });
}

/** Follows what is on its way, and takes the server's id for a new student. */
function follow(): () => void {
  const look = () => {
    if (!held) return;
    lookForKept();
    const next = lookedAgain(held.adding);
    if (next !== held.adding) changeWork(() => ({ adding: next }));
  };
  const hear = onChange(({ moved }) => {
    for (const { from, to } of moved)
      changeAdding(({ pile, run }) => ({ pile: studentNamed(pile, from, to), run: runNamed(run, from, to) }));
    look();
  });
  const timer = setInterval(look, 2000);
  return () => {
    hear();
    clearInterval(timer);
  };
}

export function openWork(first: WorkPlace): void {
  closeWork();
  held = {
    first,
    second: null,
    wanted: null,
    twoSaid: '',
    adding: { pile: NO_FILES, run: NOT_RUN },
    pages: new Map(),
    queue: [],
    read: 0,
    isLooking: false,
    said: '',
    isRunning: false,
    scan: null,
  };
  lookedAt = new Set();
  jobsOpened();
  stop = follow();
  lookForKept();
}

export function closeWork(): void {
  if (held) {
    // On their way to the server, they are the queue's now.
    const out = new Set(held.adding.run.tries.flatMap(({ fileIds, refused }) => (refused ? [] : fileIds)));
    letPagesGo([...held.pages].filter(([id]) => !out.has(id)).flatMap(([, pages]) => pages));
    held.scan?.leave();
  }
  held = null;
  stop?.();
  stop = null;
  jobsClosed();
  keepUnsaved('add work', false);
}

/** What is already in, asked of the server for each class. */
export async function lookForAdded(): Promise<void> {
  if (held) await Promise.all(placesOf(held).map(async ({ classId }) => lookForWorkIn(classId)));
}

function matchAgain(places: readonly WorkPlace[], again: (pile: Pile) => ReturnType<typeof secondClassOn>): void {
  changeWork(({ adding }) => {
    const { pile, said } = again(adding.pile);
    return { twoSaid: said, adding: { ...adding, pile: noticed(places, pile) } };
  });
}

/** This Pile Has Two Classes, on. The other class is read first. */
export async function secondOn(other: SameWork): Promise<void> {
  changeWork(() => ({ wanted: other, twoSaid: '' }));
  const came = await readOtherClass(other);
  if (held?.wanted !== other) return;
  const failed = { failed: `${other.className} can’t be read right now. Check the connection and try again.` };
  const waits = { saving: `${other.className} is still saving. Try again in a moment.` };
  if (came !== 'read') return changeWork(() => ({ wanted: null, twoSaid: { ...failed, ...waits }[came] }));
  const second: WorkPlace = { classId: other.classId, assessmentId: other.assessmentId };
  changeWork(() => ({ wanted: null, second }));
  const places = placesOf(held);
  matchAgain(places, pile => secondClassOn(places, pile));
  lookForKept();
}

export function secondOff(): void {
  if (!held?.second) return;
  const places = placesOf(held);
  changeWork(() => ({ second: null }));
  matchAgain([held.first], pile => secondClassOff(places, pile));
}
