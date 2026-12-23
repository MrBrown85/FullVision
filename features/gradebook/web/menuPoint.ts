import type { KeyboardEvent, MouseEvent } from 'react';
import type { Point } from '../../../ui/PointMenu.tsx';

/** Shift+F10. The Menu key is a right-click to the browser. */
export const isMenuKey = ({ key, shiftKey }: KeyboardEvent): boolean => shiftKey && key === 'F10';

/** Where the pointer is. Null for a key, and for the click one makes. */
export const pointOf = (event: MouseEvent | KeyboardEvent): Point | null =>
  'clientX' in event && (event.clientX || event.clientY) ? { x: event.clientX, y: event.clientY } : null;

/** Under the middle of what the keyboard is on. */
export function under(element: Element | null): Point {
  const { left = 0, width = 0, bottom = 0 } = element?.getBoundingClientRect() ?? {};
  return { x: left + width / 2, y: bottom };
}
