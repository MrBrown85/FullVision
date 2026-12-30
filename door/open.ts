// Starting FullVision and opening a class. What this device has is on screen at once, and can be marked at once: the server
// is asked for the rest behind it, and what was done meanwhile is not lost.
import '../data-api/layer.ts';
import { note } from '../data-api/news.ts';
import { browserStore } from '../layer/browser-store.ts';
import { openClassList } from '../layer/class-list.ts';
import type { TeacherId } from '../layer/ids.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { startDemoMode } from '../shared/sign-in.ts';
import { may } from './access.ts';
import { noteChoice, tellElsewhere, tellPages } from './changes.ts';
import type { ClassId } from './ids.ts';
import { layer, openFor, putTogether } from './parts.ts';
import { files, savedTeacher, server, standFor } from './session.ts';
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

async function openLayer(teacher: TeacherId): Promise<void> {
  const store = await browserStore(teacher);
  const parts = putTogether({ teacher, server, store, door: files, changed: sendSoon });
  await parts.changes.open(placeOf(teacher));
  await parts.files.waiting(); // the sync dot says so from the start
  const classes = await openClassList({ teacher, server, store, changes: parts.changes });
  stopTelling();
  openFor({ ...parts, classes });
  const stops = [
    tellPages(parts.changes),
    parts.changes.onNews(bringShown),
    parts.changes.onNews(({ classId, isElsewhere }) => {
      const isLate = broken.has(classId) && isHere(classId);
      if (isLate) broken.delete(classId);
      // The phone stays on one that didn't come, and says it will try again: it is drawn when it does.
      if (isElsewhere && (isLate || classId === openClassId() || classId === placeOf(teacher))) tellElsewhere();
    }),
  ];
  stopTelling = () => stops.forEach(stop => stop());
}

/** The teacher's classes, and the one last open, ready to read. With `signInCheck`, the classes saved on this device open
    at once, and nothing is sent until the check passes. */
export async function openFullVision(signInCheck?: Promise<unknown>): Promise<ClassId | null> {
  if (inDemoMode()) standFor(await (await import('./demo.ts')).openStandIn());
  const checked = Promise.resolve(signInCheck);
  if (!savedTeacher()) await checked; // which goes to the sign-in page
  const teacher = savedTeacher();
  if (!teacher) throw new Error('Nobody is signed in.');
  await openLayer(teacher.id);
  const begun = checked.then(startSending);
  if (!layer().classes.read().length) await begun.then(() => sendNow());
  else begun.catch(reportError);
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
    await layer().changes.open(classId);
    if (isHere(classId)) {
      broken.delete(classId);
      return sendSoon(classId);
    }
    let failure = new Error('The class did not come.');
    // Another class can be what failed.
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
    if (arriving !== call) return false;
    keepOpen(classId);
    return true;
  } finally {
    if (arriving === call) {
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

/** Whether the page must take no changes: only while a class with nothing here is on its way. */
export const isLocked = (): boolean => isArriving();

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
