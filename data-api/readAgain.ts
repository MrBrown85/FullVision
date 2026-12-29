// Asking the server again for a class that didn't load. Every page's Try Again, and a click on the sync dot, ask here.
import type { ClassId } from './ids.ts';
import './layer.ts';
import { ClassCopies } from '../shared/class-copies.ts';
import { initData, reloadOpenClass } from '../shared/data-class-loading.ts';
import { getActiveCourse } from '../shared/data-course-list.ts';
import { tellData } from '../shared/data-heard.ts';
import { retrySupabaseRecovery } from '../shared/data-landing.ts';
import { _handleExternalCourseUpdate } from '../shared/data-server-changes.ts';
import { isSupabaseDegraded } from '../shared/data-sync-status.ts';

/** Milliseconds a page waits for the answer, as today's "Checking for updates…" does. */
const LONGEST = 30_000;

/** Whether this device holds a copy of it. A failed load leaves an empty class in memory when there is none. */
export const hasSavedCopy = (classId: ClassId): boolean => ClassCopies.has('students', classId);

async function askServer(classId: ClassId): Promise<void> {
  if (isSupabaseDegraded()) await retrySupabaseRecovery(); // the server was left out since the start
  if (isSupabaseDegraded()) return;
  // Opening a class again from its saved copy would lock the page, and not wait for the server.
  if (!hasSavedCopy(classId)) await initData(classId);
  else if (classId === getActiveCourse()) await reloadOpenClass();
  else await _handleExternalCourseUpdate(classId, 'gradebook');
  tellData('data');
}

/** What is being asked now, one for each class, so two presses, or two pages, wait for the same answer. */
const asking = new Map<ClassId, Promise<void>>();

function ask(classId: ClassId): Promise<void> {
  const now = asking.get(classId) ?? askServer(classId).finally(() => asking.delete(classId));
  asking.set(classId, now);
  return now;
}

/** Ends when the server has answered or could not be reached, or after 30 seconds. What it asked goes on, and a late
    answer still brings the class. */
export async function readClassAgain(classId: ClassId): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<void>(resolve => {
    timer = setTimeout(resolve, LONGEST);
  });
  await Promise.race([ask(classId), late]).finally(() => clearTimeout(timer));
}
