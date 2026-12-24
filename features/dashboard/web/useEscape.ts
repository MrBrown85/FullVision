import { useEffect, useEffectEvent } from 'react';

/** Escape, unless a menu or the grader over the page has taken it. */
export function useEscape(close: (() => void) | null): void {
  const press = useEffectEvent((event: KeyboardEvent) => {
    if (!close || event.key !== 'Escape' || event.defaultPrevented) return;
    if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return;
    close();
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => press(event);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
}
