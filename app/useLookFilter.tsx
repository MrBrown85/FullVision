import type { ReactNode } from 'react';
import { createContext, use, useState } from 'react';

const Filter = createContext<{ readonly isNarrowed: boolean; readonly narrow: (isNarrowed: boolean) => void }>({
  isNarrowed: false,
  narrow: () => {},
});

/** Round the class list and Write Comments, whose arrow keys pass over the students the list hides. */
export function LookFilter({ children }: { readonly children: ReactNode }) {
  const [isNarrowed, narrow] = useState(false);
  return <Filter value={{ isNarrowed, narrow }}>{children}</Filter>;
}

/** Whether the list shows only the students who need a look. */
export const useLookFilter = () => use(Filter);
