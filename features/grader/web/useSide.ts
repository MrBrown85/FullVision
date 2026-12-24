import { useState } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import { lookAgain } from '../../../data-api/studentWork.ts';

/** Whether the work has its half of the page. */
export interface Side {
  /** The grade it was opened on. */
  readonly key: string;
  readonly isBeside: boolean;
  /** Try Again was pressed where the work has no half, and has its answer or not. What it brings may take one. */
  readonly tryAgain: 'none' | 'asked' | 'answered';
}

/** The page's halves stay as they were when the grade opened, so no level moves from under the pointer as the class's
    list of work comes. */
export function sideNow(was: Side, key: string, hasWork: boolean): Side {
  if (was.key !== key || (was.tryAgain !== 'none' && was.isBeside !== hasWork))
    return { key, isBeside: hasWork, tryAgain: 'none' };
  return was.tryAgain === 'answered' ? { ...was, tryAgain: 'none' } : was;
}

export function useSide(classId: ClassId, key: string, hasWork: boolean) {
  const [kept, setKept] = useState<Side>({ key, isBeside: hasWork, tryAgain: 'none' });
  const now = sideNow(kept, key, hasWork);
  if (now !== kept) setKept(now);
  const answered = () => setKept(was => (was.tryAgain === 'asked' ? { ...was, tryAgain: 'answered' } : was));
  const tryAgain = () => {
    setKept(was => ({ ...was, tryAgain: 'asked' }));
    lookAgain(classId).then(answered, answered);
  };
  return { isBeside: now.isBeside, tryAgain };
}
