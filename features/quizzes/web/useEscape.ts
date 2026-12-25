import type { RefObject } from 'react';
import { useEffect, useEffectEvent } from 'react';

const isBox = (at: Element | null): at is HTMLElement =>
  at instanceof HTMLInputElement || at instanceof HTMLTextAreaElement;

/** Escape leaves the page. In a box it only leaves the box, with what was typed kept, and an open box over the page, a
    menu or Help has it first. */
export function useEscape(page: RefObject<HTMLElement | null>, leave: () => void): void {
  const press = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.repeat) return;
    const at = document.activeElement;
    const isHere = at === null || at === document.body || page.current?.contains(at);
    if (!isHere || document.querySelector('[role=dialog], [role=alertdialog], [role=menu], aside[data-open=true]'))
      return;
    event.preventDefault();
    if (isBox(at)) at.blur();
    else leave();
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => press(event);
    document.addEventListener('keydown', listen);
    return () => document.removeEventListener('keydown', listen);
  }, []);
}
