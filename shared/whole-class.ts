// @ts-check
/* whole-class.ts: a class read to be written to a file, all of it, as the server has it now. Opening a class shows this
   device's copy first and its older observations last, which a file must wait for; and a failed load leaves the class
   empty with no word, which must never be written as if it were the class. */
import { ClassCopies } from './class-copies.ts';
import { ensureClassFresh } from './data-class-bundle.ts';
import { courseLoadFailed, loadClass } from './data-class-loading.ts';
import { _olderObservationsLoading } from './data-observations.ts';

/* With marks still to send, the check waits until they are sent: offline, for good. */
const LONGEST_CHECK_MS = 15000;

export class ClassNotLoaded extends Error {
  declare readonly cid: string;
  constructor(cid: string) {
    super('Could not load class ' + cid);
    this.cid = cid;
  }
}

/** Answers whether it is known to be whole. False: it is the copy this device has. Throws when there is none. */
export async function wholeClass(cid: string): Promise<boolean> {
  await loadClass(cid);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLong = new Promise<boolean>(resolve => {
    timer = setTimeout(() => resolve(false), navigator.onLine === false ? 0 : LONGEST_CHECK_MS);
  });
  const isFresh = await Promise.race([ensureClassFresh(cid), tooLong]);
  clearTimeout(timer);
  await _olderObservationsLoading[cid];
  if (isFresh && !courseLoadFailed(cid)) return true;
  const students = _cache.students[cid];
  if (!students || !(students.length || ClassCopies.has('students', cid))) throw new ClassNotLoaded(cid);
  return false;
}
