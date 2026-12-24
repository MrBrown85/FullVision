import { useState } from 'react';

/** Whether the work has its half of the page. */
export interface Side {
  /** The grade it was opened on. */
  readonly key: string;
  readonly isBeside: boolean;
  /** Try Again was pressed where the work has no half: what comes may take one. */
  readonly mayChange: boolean;
}

/** The page's halves stay as they were when the grade opened, so no level moves from under the pointer as the class's
    list of work comes. */
export function sideNow(was: Side, key: string, hasWork: boolean): Side {
  if (was.key === key && (was.isBeside === hasWork || !was.mayChange)) return was;
  return { key, isBeside: hasWork, mayChange: false };
}

export function useSide(key: string, hasWork: boolean) {
  const [kept, setKept] = useState<Side>({ key, isBeside: hasWork, mayChange: false });
  const now = sideNow(kept, key, hasWork);
  if (now !== kept) setKept(now);
  return { isBeside: now.isBeside, letChange: () => setKept({ ...now, mayChange: true }) };
}
