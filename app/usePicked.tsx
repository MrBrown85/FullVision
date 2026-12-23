// The students picked in the class list, for a page that narrows itself to them. On every other page a click on a name
// opens that student.
import type { ReactNode } from 'react';
import { createContext, use, useEffect, useState } from 'react';
import type { StudentId } from '../data-api/ids.ts';

type Picked = readonly StudentId[];
const NOBODY: Picked = [];
const Kept = createContext<{ readonly picked: Picked | null; readonly setPicked: (picked: Picked | null) => void }>({
  picked: null,
  setPicked: () => {},
});

/** Round the class list and the page, which share who is picked. */
export function PickedKeeper({ children }: { readonly children: ReactNode }) {
  const [picked, setPicked] = useState<Picked | null>(null);
  return <Kept value={{ picked, setPicked }}>{children}</Kept>;
}

/** For the class list: who is picked. Null when no page is picking, and a name opens its student. */
export const usePicked = () => use(Kept);

/** For a page: the students picked while it is on screen, nobody at first, and the way to change them. */
export function usePicking() {
  const { picked, setPicked } = use(Kept);
  useEffect(() => {
    setPicked(NOBODY);
    return () => setPicked(null);
  }, [setPicked]);
  return [picked ?? NOBODY, setPicked] as const;
}
