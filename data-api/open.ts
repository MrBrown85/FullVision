// Starting FullVision and opening a class, in the order the app has always started (teacher/router.ts, boot).
import { may } from './access.ts';
import { noteChoice } from './changes.ts';
import type { ClassId } from './ids.ts';
import { toClassId } from './ids.ts';
import './layer.ts';
import { _classStateText } from '../shared/class-state.ts';
import { _classFresh, _pageLocks } from '../shared/data-class-bundle.ts';
import { courseLoadFailed, initData } from '../shared/data-class-loading.ts';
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

/** Opens a class. False when it isn't one of theirs, or another was picked before this one arrived: that one is on
    screen. */
export async function openClass(classId: ClassId): Promise<boolean> {
  return may(classId, 'view') && (await switchActiveCourse(classId));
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

/** here: the server has said what the class holds. coming: it hasn't yet, and what shows is the copy on this device, if
    any. failed: it could not be asked. */
export type ClassState = 'here' | 'coming' | 'failed';

/** Whether a class's data can be taken as all there is. The page's lock can't say: it lets go after 3 seconds, answer or
    not (shared/data-class-bundle.ts, _startClassCheck). */
export function readClassState(classId: ClassId): ClassState {
  if (_classStateText(classId) || courseLoadFailed(classId)) return 'failed';
  if (!isLocked() && _classFresh[classId] !== false) return 'here';
  tellOnceAnswered(classId);
  return 'coming';
}

const waiting = new Set<ClassId>();
let timer: ReturnType<typeof setTimeout> | null = null;

/** An answer that the copy is still right changes no data, so nothing else tells the screens. */
function tellOnceAnswered(classId: ClassId): void {
  waiting.add(classId);
  timer ??= setTimeout(() => {
    const asked = [...waiting];
    waiting.clear();
    timer = null;
    if (asked.some(id => readClassState(id) !== 'coming')) noteChoice();
  }, 500);
}

export const isDemo = (): boolean => inDemoMode();

/** Puts the sample class back as it was. Does nothing outside Demo Mode. */
export async function resetDemo(): Promise<void> {
  await resetDemoData();
  const first = openClassId();
  if (first) await switchActiveCourse(first);
}
