// Which private notes the teacher is showing, for any page that lists some.
import { useState } from 'react';

/** None at first: every one is hidden again when its page is left. `toggle` shows a note's words, or hides them. */
export function useUncovered() {
  const [uncovered, setUncovered] = useState<ReadonlySet<string>>(new Set());
  const toggle = (key: string) => {
    const next = new Set(uncovered);
    if (!next.delete(key)) next.add(key);
    setUncovered(next);
  };
  return { uncovered, toggle };
}
