import { createContext, use } from 'react';

/** Says what was just done, with an Undo that takes it back. One at a time. `lasts` in milliseconds; `onGone` when it
 * goes with no Undo pressed. */
export type Say = (
  words: string,
  onUndo: () => void,
  more?: { readonly lasts?: number; readonly onGone?: () => void },
) => void;

export const SaidContext = createContext<Say>(() => {});
export const useSaid = (): Say => use(SaidContext);
