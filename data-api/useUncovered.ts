// Which private notes the teacher is showing, for any page that lists some.
import { useEffect, useState } from 'react';
import type { News } from './changes.ts';
import { onChange } from './changes.ts';

/** The same notes (`coverOf`'s keys), once the server has named some. */
export function followed(keys: ReadonlySet<string>, moved: News['moved']): ReadonlySet<string> {
  const names = new Map(moved.map(({ from, to }) => [from, to]));
  const isMoved = [...keys].some(key => key.split('|').some(id => names.has(id)));
  if (!isMoved) return keys;
  return new Set(
    [...keys].map(key =>
      key
        .split('|')
        .map(id => names.get(id) ?? id)
        .join('|'),
    ),
  );
}

/** None at first: every one is hidden again when its page is left. `toggle` shows a note's words, or hides them. */
export function useUncovered() {
  const [uncovered, setUncovered] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => onChange(({ moved }) => setUncovered(keys => followed(keys, moved))), []);
  const toggle = (key: string) => {
    const next = new Set(uncovered);
    if (!next.delete(key)) next.add(key);
    setUncovered(next);
  };
  return { uncovered, toggle };
}
