// Starting FullVision and opening a class. What this device has is on screen at once, locked until the server has said the
// sign-in is good or can't be reached (docs/DECISIONS.md, "Start-up draws the saved class list first"). Then it can be
// marked at once: the server is asked for the rest behind it, and what was done meanwhile is not lost.
import { note } from './news.ts';
import { browserStore } from '../layer/browser-store.ts';
import { openClassList } from '../layer/class-list.ts';
import type { TeacherId } from '../layer/ids.ts';
import { inDemoMode } from '../shared/session-calls.ts';
import { startDemoMode } from '../shared/sign-in.ts';
import { may } from './access.ts';
import { noteChoice, tellElsewhere, tellPages } from './changes.ts';
import type { ClassId } from './ids.ts';
import { layer, openFor, putTogether } from './parts.ts';
import { sendFromBefore, sendReports } from './report.ts';
import { askAfter, files, savedTeacher, server, standFor } from './session.ts';
import { hasListCome, readLine, sendNow, sendSoon, startSending, stopSending } from './sending.ts';

/** The class last open, kept with the account and so the same on every device. */
const LAST_OPEN = 'open_class';
let opened: ClassId | null = null;

const isListed = (id: ClassId | null): boolean =>
  layer()
    .classes.read()
    .some(each => each.id === id);

/** The class last open. Null when the teacher has none. */
export function openClassId(): ClassId | null {
  if (isListed(opened)) return opened;
  const classes = layer().classes.read();
  const inUse = classes.filter(({ isArchived }) => !isArchived);
  const last = layer().own?.choice(LAST_OPEN);
  return (inUse.find(({ id }) => id === last) ?? inUse[0] ?? classes[0])?.id ?? null;
}

/** The place that holds what is a teacher's own goes by the teacher's id. */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- as the comment above says
const placeOf = (teacher: TeacherId): ClassId => teacher as string as ClassId;

let stopTelling = (): void => undefined;

async function openLayer(teacher: TeacherId, checked: Promise<unknown> | null): Promise<void> {
  const store = await browserStore(teacher, checked);
  const parts = putTogether({ teacher, server, store, door: files, changed: sendSoon });
  // Asked for together: one at a time, each is a wait for this device. The class list opens the classes with something
  // waiting, not shown too, so the sync dot and Sign Out say it from the start.
  const [classes] = await Promise.all([
    openClassList({ teacher, server, store, changes: parts.changes }),
    parts.changes.open(placeOf(teacher)),
    parts.files.waiting(),
  ]);
  stopTelling();
  openFor({ ...parts, classes });
  const stops = [
    tellPages(parts.changes),
    parts.changes.onNews(bringShown),
    parts.changes.onNews(({ classId, isElsewhere }) => {
      if (isHere(classId)) broken.delete(classId); // it came late
      if (isElsewhere && (classId === openClassId() || classId === placeOf(teacher))) tellElsewhere();
    }),
  ];
  stopTelling = () => stops.forEach(stop => stop());
}

let isChecking = false;

/** Locks the page until the check has ended. One that fails ends in the sign-in page, and never here: what was done
    meanwhile was written nowhere, so it goes with this page. */
async function lockedFor(signInCheck: Promise<unknown>): Promise<void> {
  isChecking = true;
  await signInCheck.catch(reportError);
  isChecking = false;
  noteChoice();
}

/** The teacher's classes, and the one last open, ready to read. With `signInCheck`, the classes saved on this device open
    at once, and nothing is taken, written or sent until it has ended. */
export async function openFullVision(signInCheck?: Promise<unknown>): Promise<ClassId | null> {
  if (inDemoMode()) standFor(await (await import('./demo.ts')).openStandIn());
  const checked = signInCheck ? lockedFor(signInCheck) : null;
  if (checked) askAfter(checked);
  if (!savedTeacher()) await checked; // which goes to the sign-in page
  const teacher = savedTeacher();
  if (!teacher) throw new Error('Nobody is signed in.');
  await openLayer(teacher.id, checked);
  // What this device has of the class on screen is read before anything is asked of the server, so no answer comes between
  // the teacher and their class. A class that can't be read is brought below, and says so.
  const last = openClassId();
  if (last && !isHere(last))
    await layer()
      .changes.open(last)
      .catch(() => undefined);
  const begun = Promise.resolve(checked).then(startSending);
  begun.then(() => sendReports(true)).catch(reportError);
  begun.then(sendFromBefore).catch(reportError);
  if (!layer().classes.read().length) {
    await begun
      .then(() => sendNow())
      .catch((failure: unknown) => {
        // What couldn't be sent is no reason to stay shut, once the classes are known.
        if (!hasListCome()) throw failure;
      });
  }
  const first = openClassId();
  if (first) {
    // One that can't come is said on its page. The teacher's other classes can still be opened.
    await bring(first).catch(() => undefined);
    // The account may still say another, opened on another device since. This page stays on the one it has.
    if (!opened && isListed(first)) opened = first;
  }
  return openClassId();
}

/** The one on screen can go while it is open, deleted on another device. The one shown in its place is brought. */
function bringShown(): void {
  const shown = openClassId();
  if (shown && !arriving && !coming.has(shown) && !broken.has(shown) && !isHere(shown))
    bring(shown).catch(() => undefined);
}

const broken = new Set<ClassId>();
const coming = new Set<ClassId>();

/** Whether the last try to open it broke off. While it is tried again it still did, so Try Again stays on the page. */
export const couldNotOpen = (classId: ClassId): boolean => broken.has(classId);

/** Whether the class list is the server's. Until it is, a class made on another device may be missing from it. */
export const readListState = (): 'read' | 'on its way' | 'not read' =>
  hasListCome() ? 'read' : readLine() === 'fine' ? 'on its way' : 'not read';

/** Whether there is anything of it here to read. */
export const isHere = (classId: ClassId): boolean => layer().things.read(classId, 'class', classId) !== null;

/** Has a class ready to read: from this device, or from the server when it has never been here. The pages are told how it
    went, unless it was here already: one that asked while it was on its way keeps that answer until it is told. */
export async function bring(classId: ClassId): Promise<void> {
  const wasHere = isHere(classId);
  coming.add(classId);
  try {
    if (!wasHere) await layer().changes.open(classId);
    if (isHere(classId)) {
      broken.delete(classId);
      return sendSoon(classId);
    }
    let failure = new Error('The class did not come.');
    // It can be here all the same, when only a later part of it failed.
    await sendNow(classId).catch((error: Error) => (failure = error));
    if (!isHere(classId)) throw failure;
    broken.delete(classId);
  } catch (failure) {
    broken.add(classId);
    throw failure;
  } finally {
    coming.delete(classId);
    if (!wasHere) note({ data: true, saving: true }); // the sync dot says it too
  }
}

/** Has the teacher's other classes in use ready, one at a time, so switching to one doesn't start from nothing. */
export async function bringOthers(): Promise<void> {
  const others = layer()
    .classes.read()
    .filter(({ id, isArchived }) => !isArchived && !isHere(id));
  for (const { id } of others) await bring(id).catch(() => undefined); // it is tried again when it is opened
}

/** Opens a class. False when it isn't one of theirs, or another was picked before this one arrived: that one is on
    screen. Asked twice for the same class, both are true. */
export async function openClass(classId: ClassId): Promise<boolean> {
  return may(classId, 'view') && ((await arrive(classId)) || openClassId() === classId);
}

let arriving: symbol | null = null; // the last call to arrive, not its class: one class can be picked twice

async function arrive(classId: ClassId): Promise<boolean> {
  const call = Symbol();
  arriving = call;
  noteChoice();
  try {
    await bring(classId);
    return arriving === call;
  } finally {
    if (arriving === call) {
      // One that didn't come is the one open too: its pages say so, with Try Again, not the class before's.
      keepOpen(classId);
      arriving = null;
      noteChoice();
    }
  }
}

function keepOpen(classId: ClassId): void {
  opened = classId;
  const { own, classes } = layer();
  // An archived one is open until another is, or FullVision closes.
  const isArchived = classes.read().find(({ id }) => id === classId)?.isArchived;
  if (isArchived || own?.choice(LAST_OPEN) === classId) return;
  own?.choose(LAST_OPEN, classId);
}

/** For the Dashboard, which never shows an archived class: the one open before it is open again. */
export function leaveArchived(): void {
  const open = layer()
    .classes.read()
    .find(({ id }) => id === opened);
  if (!open?.isArchived) return;
  opened = null;
  noteChoice();
}

/** Demo Mode, with its sample class. */
export async function openDemo(): Promise<ClassId | null> {
  startDemoMode();
  return openFullVision();
}

/** Whether the page must take no changes: a class with nothing here is on its way, or the sign-in isn't checked yet. */
export const isLocked = (): boolean => isArriving() || isChecking;

/** Whether any class picked is still on its way. */
export const isSwitching = (): boolean => isArriving();

/** Whether the class just picked is, with nothing of it to show. */
export const isArriving = (): boolean => arriving !== null;

export const isDemo = (): boolean => inDemoMode();

/** Puts the sample class back as it was. Does nothing outside Demo Mode. */
export async function resetDemo(): Promise<void> {
  if (!isDemo()) return;
  stopSending();
  await (await import('./demo.ts')).forgetDemo();
  opened = null;
  await openFullVision();
  noteChoice();
}
