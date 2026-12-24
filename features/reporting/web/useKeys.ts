import { useEffect, useEffectEvent } from 'react';

/** Something is open over the page, which the page's own keys then leave alone. */
export const isUnderSheet = (): boolean => document.querySelector('[role="dialog"]') !== null;

/** Hears a key pressed anywhere on the page, but for one already answered. */
export function useKeys(answer: (event: KeyboardEvent) => void): void {
  const hear = useEffectEvent((event: KeyboardEvent) => {
    if (!event.defaultPrevented) answer(event);
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => hear(event);
    document.addEventListener('keydown', listen);
    return () => document.removeEventListener('keydown', listen);
  }, []);
}
