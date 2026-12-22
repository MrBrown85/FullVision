import { useCallback, useEffect, useState } from 'react';
import type { Place } from '../model/moves.ts';

/** A few words beside a cell. */
export interface Tip {
  readonly words: string;
  readonly place: Place;
  /** A score that was not saved. It is said over its cell, clear of the box that has opened after it, and stays a while
      whatever is chosen next. */
  readonly isRefusal: boolean;
}

/** Milliseconds, as today's message (shared/points-typed.ts). */
const REFUSAL_SHOWN = 6000;

export function useTip() {
  const [tip, setTip] = useState<Tip | null>(null);
  useEffect(() => {
    if (!tip?.isRefusal) return undefined;
    const timer = setTimeout(() => setTip(null), REFUSAL_SHOWN);
    return () => clearTimeout(timer);
  }, [tip]);
  const moveOn = useCallback(() => setTip(was => (was?.isRefusal ? was : null)), []);
  return { tip, say: setTip, moveOn };
}
