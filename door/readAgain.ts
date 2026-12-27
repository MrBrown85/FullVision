// Asking the server again for a class that didn't load. Every page's Try Again, and a click on the sync dot, ask here.
import type { ClassId } from './ids.ts';
import { bring, isHere } from './open.ts';
import { sendNow } from './sending.ts';

/** Milliseconds a page waits for the answer. */
const LONGEST = 30_000;

/** Whether this device holds a copy of it. */
export const hasSavedCopy = (classId: ClassId): boolean => isHere(classId);

/** Ends when the server has answered or could not be reached, or after 30 seconds. What it asked goes on, and a late
    answer still brings the class. */
export async function readClassAgain(classId: ClassId): Promise<void> {
  const late = new Promise<void>(resolve => {
    setTimeout(resolve, LONGEST);
  });
  await Promise.race([isHere(classId) ? sendNow() : bring(classId), late]).catch(() => undefined); // the dot says so
}
