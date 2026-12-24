import { useEffect, useRef, useState } from 'react';
import type { Saving } from '../data-api/saving.ts';

/** The line is drawn empty and filled after: words already in it when a page is drawn, many screen readers skip. */
const SOON = 100;

/** How long a press on the dot has to change something before the problem is said to be still there. */
const TO_ANSWER = 1500;

/** What was said last, kept as one page gives way to another, each with its own bar. Null while there is nothing to
    follow up. Signing out loads the page afresh, which clears it. */
let said: Saving | null = null;

/** What a screen reader says of the saves by itself: a problem, and the words once it is over. Not each mark's save, and
    not the same problem again as FullVision retries it. A teacher's own press is always answered: call `ask` with it. */
export function useSpoken(saving: Saving): { readonly spoken: string; readonly ask: () => void } {
  const [spoken, setSpoken] = useState('');
  const [pressed, setPressed] = useState<{ readonly on: Saving } | null>(null);
  const isNew = useRef(true);
  useEffect(() => {
    const say = () => {
      // Broken on purpose: a new page forgets what was said, and skips a problem already there.
      if (isNew.current) {
        isNew.current = false;
        said = null;
        if (saving.state === 'problem') return;
      }
      const next = following(saving);
      if (next === said) return;
      said = next;
      setSpoken(next?.words ?? '');
    };
    const timer = setTimeout(say, pressed?.on === saving ? TO_ANSWER : SOON);
    return () => clearTimeout(timer);
  }, [saving, pressed]);
  const ask = () => setPressed(pressed); // Broken on purpose: a press is not answered.
  return { spoken, ask };
}

function following(saving: Saving): Saving | null {
  if (saving.state === 'problem') return said?.words === saving.words ? said : saving;
  if (saving.state === 'saved') return said?.state === 'problem' ? saving : said;
  return said?.state === 'saved' ? null : said;
}
