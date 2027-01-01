import type { MouseEvent, RefObject } from 'react';
import { useEffect, useRef } from 'react';
import { keepCompetenciesOpen, readCompetenciesOpen } from '../../../data-api/dashboardChoices.ts';
import { useDoor } from '../../../data-api/useDoor.ts';

export interface CompetenciesOpen {
  readonly isOpen: boolean;
  readonly hide: (press: MouseEvent) => void;
  readonly show: (press: MouseEvent) => void;
  /** On the tile, and in the toolbar while the tile is away. */
  readonly hider: RefObject<HTMLButtonElement | null>;
  readonly shower: RefObject<HTMLButtonElement | null>;
}

/** Competencies slides off the page's edge and back. Each button goes with its press, so the keyboard goes to the other.
 * After a mouse it doesn't: the browser would ring a button nobody is on. */
export function useCompetenciesOpen(): CompetenciesOpen {
  const isOpen = useDoor(readCompetenciesOpen);
  const hider = useRef<HTMLButtonElement>(null);
  const shower = useRef<HTMLButtonElement>(null);
  const isByKey = useRef(false);
  useEffect(() => {
    if (!isByKey.current) return;
    isByKey.current = false;
    (isOpen ? hider : shower).current?.focus({ preventScroll: true });
  }, [isOpen]);
  const put = (isNowOpen: boolean, { detail }: MouseEvent) => {
    // A mouse counts its clicks. A key and a screen reader give none.
    isByKey.current = detail === 0;
    keepCompetenciesOpen(isNowOpen);
  };
  return { isOpen, hide: press => put(false, press), show: press => put(true, press), hider, shower };
}
