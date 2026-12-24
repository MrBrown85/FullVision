// Starting FullVision and opening a class, in the order the app has always started (teacher/router.ts, boot).
import { may } from './access.ts';
import { noteChoice } from './changes.ts';
import type { ClassId } from './ids.ts';
import { toClassId } from './ids.ts';
import './layer.ts';
import { _pageLocks } from '../shared/data-class-bundle.ts';
import { initData } from '../shared/data-class-loading.ts';
import { getActiveCourse } from '../shared/data-course-list.ts';
import { switchActiveCourse } from '../shared/data-courses-terms.ts';
import { inDemoMode, loadSeedIfNeeded, resetDemoData } from '../shared/data-demo.ts';
import { initAllCourses } from '../shared/data-landing.ts';
import { migrateAllStudents } from '../shared/data-shape-upgrades.ts';
import { startDemoMode } from '../shared/sign-in.ts';

let started = false;

/** The class last open. Null when the teacher has none. */
export function openClassId(): ClassId | null {
  const active: unknown = getActiveCourse();
  return active ? toClassId(active) : null;
}

/** The teacher's classes, and the one last open, ready to read. With `signInCheck`, the classes saved on this device open
    at once, and nothing is sent until the check passes. */
export async function openFullVision(signInCheck?: Promise<unknown>): Promise<ClassId | null> {
  started = true;
  await initAllCourses(signInCheck ? { signInCheck } : null);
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

/** Opens a class. False when it isn't one of theirs, or another was picked before this one arrived: that one is on
    screen. */
export async function openClass(classId: ClassId): Promise<boolean> {
  if (!may(classId, 'view')) return false;
  broken.delete(classId);
  try {
    return await arrive(classId);
  } catch (failure) {
    broken.add(classId);
    noteChoice();
    throw failure;
  }
}

let arriving: symbol | null = null; // the last call to arrive, not its class: one class can be picked twice

async function arrive(classId: ClassId): Promise<boolean> {
  const call = Symbol();
  arriving = call;
  try {
    return await switchActiveCourse(classId);
  } finally {
    if (arriving === call) {
      arriving = null;
      noteChoice();
    }
  }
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
