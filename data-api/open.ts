// Starting FullVision and opening a class, in the order the app has always started (teacher/router.ts, boot).
import { may } from './access.ts';
import { noteChoice } from './changes.ts';
import { fieldsOf } from './check.ts';
import type { ClassId } from './ids.ts';
import { toClassId } from './ids.ts';
import './keptCopy.ts';
import { keepRefusedWork } from './keptRefused.ts';
import './layer.ts';
import { _pageLocks, setPageLock } from '../shared/data-class-bundle.ts';
import { initData, preloadClasses } from '../shared/data-class-loading.ts';
import { getActiveCourse, isCourseArchived } from '../shared/data-course-list.ts';
import { noteClassOpenedSoon, switchActiveCourse } from '../shared/data-courses-terms.ts';
import { inDemoMode, loadSeedIfNeeded, resetDemoData } from '../shared/data-demo.ts';
import { _savedClassListFor, initAllCourses } from '../shared/data-landing.ts';
import { migrateAllStudents } from '../shared/data-shape-upgrades.ts';
import { isSupabaseDegraded } from '../shared/data-sync-status.ts';
import { COURSES } from '../shared/data.ts';
import { v2Queue } from '../shared/offline-queue.ts';
import { startDemoMode } from '../shared/sign-in.ts';

// The phone's page shows no kept work, so there a refusal still lets its pages go and says so on the sync dot.
if (!fieldsOf(window)['__MOBILE']) keepRefusedWork();

let started = false;
/** The class list saved on this device, once it has opened ahead of the server's. */
let savedList: unknown = null;

/** An archived class the teacher opened. It is open until another is, or FullVision closes: `getActiveCourse` never says
    one, and the class saved as last open stays the one before it. */
let archivedOpen: ClassId | null = null;

/** The class last open. Null when the teacher has none. */
export function openClassId(): ClassId | null {
  if (archivedOpen && isCourseArchived(archivedOpen)) return archivedOpen;
  const active: unknown = getActiveCourse();
  return active ? toClassId(active) : null;
}

/** The teacher's classes, and the one last open, ready to read. With `signInCheck`, the classes saved on this device open
    at once, and nothing is sent until the check passes. */
export async function openFullVision(signInCheck?: Promise<unknown>): Promise<ClassId | null> {
  started = true;
  const teacher = signInCheck && !inDemoMode() && v2Queue.savedUser()?.id;
  const isSaved = Boolean(teacher && _savedClassListFor(teacher));
  await initAllCourses(signInCheck ? { signInCheck } : null);
  if (isSaved) savedList = COURSES;
  const first = openClassId();
  if (first) await initData(first);
  // The server's list, taken while that class loaded, may no longer hold it.
  const now = openClassId();
  if (now && now !== first) await initData(now);
  await loadSeedIfNeeded();
  migrateAllStudents();
  return openClassId();
}

const broken = new Set<ClassId>();

/** Whether the last try to open it broke off. The data layer doesn't say so of the class itself. */
export const couldNotOpen = (classId: ClassId): boolean => broken.has(classId);
/** Whether the class list is the server's. Until it is, a class made on another device may be missing from it. */
export function readListState(): 'read' | 'on its way' | 'not read' {
  if (isSupabaseDegraded()) return 'not read';
  return savedList && savedList === COURSES ? 'on its way' : 'read';
}

/** Has the teacher's other classes in use ready, one at a time, so switching to one doesn't start from nothing. */
export const bringOthers = (): Promise<void> => preloadClasses();

/** Opens a class. False when it isn't one of theirs, or another was picked before this one arrived: that one is on
    screen. Asked twice for the same class, both are true. */
export async function openClass(classId: ClassId): Promise<boolean> {
  return may(classId, 'view') && ((await arrive(classId)) || openClassId() === classId);
}

let arriving: symbol | null = null; // the last call to arrive, not its class: one class can be picked twice

async function arrive(classId: ClassId): Promise<boolean> {
  const call = Symbol();
  arriving = call;
  broken.delete(classId);
  archivedOpen = isCourseArchived(classId) ? classId : null;
  try {
    const isLast = archivedOpen ? await readArchived(archivedOpen) : await switchActiveCourse(classId);
    return isLast && arriving === call;
  } catch (failure) {
    broken.add(classId);
    throw failure;
  } finally {
    if (arriving === call) {
      arriving = null;
      noteChoice();
    }
  }
}

/** Loads it as `switchActiveCourse` loads the others. Opening it keeps its photos another year, as theirs does. */
async function readArchived(classId: ClassId): Promise<true> {
  setPageLock('switching', true);
  try {
    await initData(classId);
  } finally {
    setPageLock('switching', false);
  }
  noteClassOpenedSoon(classId, true);
  return true;
}

/** For the Dashboard, which never shows an archived class: the one open before it is open again. */
export function leaveArchived(): void {
  if (!archivedOpen) return;
  archivedOpen = null;
  noteChoice();
}

/** Demo Mode. It wipes FullVision's data from this device and makes the sample class, so ask the teacher first. Only in
    a page or an engine that has opened nothing yet: what is already read stays in memory, real students included. */
export async function openDemo(): Promise<ClassId | null> {
  if (started) throw new Error('Demo Mode needs a fresh start: reload the page, or start the engine again.');
  startDemoMode();
  return openFullVision();
}

/** Whether the page must take no changes: a class is on its way, or what shows is the copy saved on this device and the
    server hasn't yet said that it is current and that the teacher is still signed in (docs/DECISIONS.md, "Start-up draws
    the saved class list first"). */
export const isLocked = (): boolean => Object.values(_pageLocks).some(count => count > 0);

/** Whether any class picked is still on its way. */
export const isSwitching = (): boolean => (_pageLocks['switching'] ?? 0) > 0;

/** Whether the class just picked is, with nothing of it to show. Not one picked before it: that may take as long as it
    likes. */
export const isArriving = (): boolean => arriving !== null;

export const isDemo = (): boolean => inDemoMode();

/** Puts the sample class back as it was. Does nothing outside Demo Mode. */
export async function resetDemo(): Promise<void> {
  await resetDemoData();
  const first = openClassId();
  if (first) await arrive(first);
}
