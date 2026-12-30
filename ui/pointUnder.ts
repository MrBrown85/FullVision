import type { Point } from './PointMenu.tsx';

/** Where a button's menu opens: just under it, or over it where there is no room below. `across`: how far along it. */
export function pointUnder(button: HTMLElement, across = 0): Point {
  const { left, bottom, height } = button.getBoundingClientRect();
  return { x: left + across, y: bottom + 4, over: height + 8 };
}
