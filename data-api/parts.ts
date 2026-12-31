// Every part of the new layer, put together for whoever is signed in. Until someone is, they are there and empty, so a
// read before sign-in finds nothing rather than failing.
import { openAssessments } from '../layer/assessments.ts';
import type { Edit, MarkState, Server } from '../layer/change.ts';
import { openBulletins } from '../layer/bulletins.ts';
import type { Changes } from '../layer/changes.ts';
import { openChanges } from '../layer/changes.ts';
import type { ClassList } from '../layer/class-list.ts';
import { openEachStudent } from '../layer/each-student.ts';
import { openFeedback } from '../layer/feedback.ts';
import type { FileDoor } from '../layer/files.ts';
import { openFiles } from '../layer/files.ts';
import { openForms } from '../layer/forms.ts';
import { openHandouts } from '../layer/handouts.ts';
import { openHandins } from '../layer/handins.ts';
import type { ClassId, TeacherId } from '../layer/ids.ts';
import { openMarks } from '../layer/marks.ts';
import { openMarkups } from '../layer/markups.ts';
import { memoryStore } from '../layer/memory-store.ts';
import { openNoSchool } from '../layer/no-school.ts';
import { openOwn } from '../layer/own.ts';
import { openPrinted } from '../layer/printed.ts';
import { openProgress } from '../layer/progress.ts';
import { openReports } from '../layer/reports.ts';
import { openRubrics } from '../layer/rubrics.ts';
import type { Store } from '../layer/store.ts';
import { openObservations } from '../layer/observations.ts';
import { openStickers } from '../layer/stickers.ts';
import { openStudents } from '../layer/students.ts';
import { openTeams } from '../layer/teams.ts';
import { openThings } from '../layer/things.ts';
import { openTries } from '../layer/tries.ts';
import { bulletinReaders, printedPages, starterUses } from './session.ts';

interface Needs {
  readonly teacher: TeacherId | null;
  readonly server: Server;
  readonly store: Store;
  readonly door: FileDoor;
  /** Something was changed here, and waits to be sent. */
  readonly changed: () => void;
}

const newId = (): string => crypto.randomUUID();

const EMPTY: MarkState = { parts: {}, returned: {} };
const NONE: readonly string[] = [];

/** A class that isn't open yet reads as an empty one, as a page may be drawn before its class is here. */
function reading(changes: Changes, changed: () => void): Changes {
  const isOpen = (classId: ClassId): boolean => changes.opened().includes(classId);
  return {
    open: classId => changes.open(classId),
    read: (classId, key) => (isOpen(classId) ? changes.read(classId, key) : EMPTY),
    readOver: (classId, key, stored) => changes.readOver(classId, key, stored),
    keys: classId => (isOpen(classId) ? changes.keys(classId) : NONE),
    opened: () => changes.opened(),
    add(classId, edits, more) {
      const id = changes.add(classId, edits, more);
      changed();
      return id;
    },
    isWaiting: (classId, id) => isOpen(classId) && changes.isWaiting(classId, id),
    waitingOn: (classId, key) => (isOpen(classId) ? changes.waitingOn(classId, key) : []),
    refused: classId => (isOpen(classId) ? changes.refused(classId) : []),
    letGo: (classId, ids) => changes.letGo(classId, ids),
    stands: id => changes.stands(id),
    did: ids => changes.did(ids),
    isWrittenOver: ids => changes.isWrittenOver(ids),
    undo(id) {
      const back = changes.undo(id);
      changed();
      return back;
    },
    send: about => changes.send(about),
    isOnServer: (classId, key) => changes.isOnServer(classId, key),
    owe: (about, isNow) => changes.owe(about, isNow),
    isOwed: classId => changes.isOwed(classId),
    sendNext: () => changes.sendNext(),
    late: changes.late,
    saving: () => changes.saving(),
    onNews: hear => changes.onNews(hear),
  };
}

const days = new Map<string, Intl.DateTimeFormat>();
/** The day it is, or was at a moment, in a time zone: "2026-10-16". */
export function dayIn(timeZone: string, at = new Date()): string {
  const day = days.get(timeZone) ?? new Intl.DateTimeFormat('sv-SE', { timeZone });
  days.set(timeZone, day);
  return day.format(at);
}

/** Asks the server for one change now, and never keeps it to send later. False when it is refused. Rejects when no answer
    came: the server may have it, and the next news says. */
const askingNow =
  ({ store, server }: Pick<Needs, 'store' | 'server'>) =>
  async (classId: ClassId, edits: readonly Edit[]): Promise<boolean> => {
    const change = { id: newId(), age: 0, edits };
    const { number: since } = await store.glance(classId);
    const { outcomes } = await server.exchange({ device: store.device, classId, since, changes: [change] });
    return outcomes.some(({ id, is }) => id === change.id && is === 'done');
  };

export function putTogether({ teacher, server, store, door, changed }: Needs) {
  const changes = reading(openChanges({ server, store, now: () => Date.now(), newId }), changed);
  const things = openThings(changes);
  const rubrics = openRubrics({ changes, things, newId });
  const teams = openTeams({ changes, things });
  const today = (classId: ClassId): string =>
    dayIn(things.read(classId, 'class', classId)?.timeZone ?? 'America/Vancouver');
  const work = openAssessments({ changes, things, rubrics, teams, newId, today });
  const isOnRoster = (classId: ClassId, student: Parameters<typeof things.read<'student'>>[2]) =>
    things.read(classId, 'student', student) !== null;
  const holdsGrades = (classId: ClassId): boolean => {
    const its = things.read(classId, 'class', classId);
    return Boolean(its?.studentPage) && its?.returns === 'on_return';
  };
  const files = openFiles({ changes, store, door });
  return {
    teacher,
    changes,
    things,
    rubrics,
    teams,
    today,
    work,
    eachStudent: openEachStudent({ changes, things, work }),
    noSchool: openNoSchool({ things }),
    students: openStudents({ changes, things, newId }),
    stickers: openStickers({ things, newId }),
    marks: openMarks({ changes, workOf: work.workOf, isOnRoster, holdsGrades }),
    files,
    countRefused: () => store.countRefused(),
    handouts: openHandouts({ changes, things, files, newId }),
    handins: openHandins({ changes, things, files, teams, newId }),
    markups: openMarkups({ changes, things }),
    progress: openProgress({ changes, things, now: () => new Date() }),
    tries: openTries({ changes, things, newId }),
    printed: openPrinted({ changes, things, pages: printedPages, now: () => new Date(), newId }),
    reports: openReports({ changes, things, now: () => new Date() }),
    observations: openObservations({ changes, things, newId }),
    forms: openForms({ changes, things, newId }),
    bulletins: openBulletins({ changes, things, files, readers: bulletinReaders, now: () => new Date(), newId }),
    feedback: openFeedback({ things, now: () => new Date() }),
    own: teacher && openOwn({ changes, things, teacher, uses: starterUses, newId }),
    askNow: askingNow({ store, server }),
  };
}
type Parts = ReturnType<typeof putTogether> & { readonly classes: ClassList };

const nobody = async (): Promise<never> => Promise.reject(new Error('Nobody is signed in.'));
const NOBODY: Needs = {
  teacher: null,
  server: { exchange: nobody, classes: nobody },
  store: memoryStore('nobody'),
  door: { put: nobody, arrived: nobody, get: nobody },
  changed: () => undefined,
};

let now: Parts = { ...putTogether(NOBODY), classes: { read: () => [], refresh: nobody } };

/** The layer as it is open now. Never kept: signing in puts another in its place. */
export const layer = (): Parts => now;
export function openFor(parts: Parts): void {
  now = parts;
}
