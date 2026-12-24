// Asking the server again for a class that didn't load. Every page's Try Again, and a click on the sync dot, ask here.
import type { ClassId } from './ids.ts';
import {
  _handleExternalCourseUpdate,
  ClassCopies,
  initData,
  isSupabaseDegraded,
  retrySupabaseRecovery,
  tellData,
} from './layer.ts';

/** Milliseconds a page waits for the answer, as today's "Checking for updates…" does. */
const LONGEST = 30_000;

/** Whether this device holds a copy of it. A failed load leaves an empty class in memory when there is none. */
export const hasSavedCopy = (classId: ClassId): boolean => ClassCopies.has('students', classId);

async function askServer(classId: ClassId): Promise<void> {
  if (isSupabaseDegraded()) await retrySupabaseRecovery(); // the server was left out since the start
  if (isSupabaseDegraded()) return;
  // Opening a class again from its saved copy would lock the page, and not wait for the server.
  await (hasSavedCopy(classId) ? _handleExternalCourseUpdate(classId, 'gradebook') : initData(classId));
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
