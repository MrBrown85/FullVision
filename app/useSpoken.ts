import { useEffect, useState } from 'react';
import type { Saving } from '../data-api/saving.ts';

/** How long a press on the dot has to change something before the problem is said to be still there. */
const TO_ANSWER = 1500;

/** What a screen reader says of the saves by itself: a problem, and the words once it is over. Not each mark's save, and
    not the same problem again as FullVision retries it. A teacher's own press is always answered: call `ask` with it. */
export function useSpoken(saving: Saving): { readonly spoken: string; readonly ask: () => void } {
  const { state, words } = saving;
  const [said, setSaid] = useState<Saving | null>(null);
  const [asked, setAsked] = useState<'pressed' | 'trying' | null>(null);
  let now = said;
  if (state === 'problem' && said?.words !== words) now = saving;
  else if (state === 'saved' && said?.state === 'problem') now = saving;
  else if (state === 'saving' && said?.state === 'saved') now = null;
  if (now !== said) setSaid(now);
  let waits = asked;
  if (asked && state === 'saving') waits = 'trying';
  else if (state === 'saved' || asked === 'trying') waits = null;
  if (waits !== asked) setAsked(waits);
  useEffect(() => {
    if (asked !== 'pressed') return undefined;
    const timer = setTimeout(() => setAsked(null), TO_ANSWER);
    return () => clearTimeout(timer);
  }, [asked]);
  // Empty until the answer comes: words put back are new ones to a screen reader.
  return { spoken: waits ? '' : (now?.words ?? ''), ask: () => setAsked('pressed') };
}
