import { useLocation } from '@tanstack/react-router';
import { createContext, useEffect, useState } from 'react';
import { readRosterOpen, setRosterOpen } from '../data-api/roster.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { useMedia } from './useMedia.ts';

/** At this width there is no room for the list beside the page, so it opens over the page (Frame.module.css). */
const NARROW = '(max-width: 1024px)';

/** The same, for a page inside the frame. */
export const ListOpen = createContext(false);
/** For a page with nobody to show: opens the list over it, where there is no room beside it. */
export const ListOver = createContext(() => {});

/** Whether the student list is open. A wide window keeps the teacher's choice. In a narrow one it starts closed, and
    closes again on Escape, a click on the page or another page opening. */
export function useRosterPanel() {
  const isNarrow = useMedia(NARROW);
  const isKeptOpen = useDoor(readRosterOpen);
  const page = useLocation({ select: ({ href }) => href });
  const [openOver, setOpenOver] = useState<string | null>(null);
  // Widened: the list stands beside the page again, and doesn't open by itself when the window is next narrow.
  if (!isNarrow && openOver !== null) setOpenOver(null);
  const isOver = isNarrow && openOver === page;

  useEffect(() => {
    if (!isOver) return undefined;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) setOpenOver(null);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [isOver]);

  return {
    isOpen: isNarrow ? isOver : isKeptOpen,
    isOver,
    toggle: () => (isNarrow ? setOpenOver(isOver ? null : page) : setRosterOpen(!isKeptOpen)),
    openOver: () => isNarrow && setOpenOver(page),
    close: () => setOpenOver(null),
  };
}
