import type { KeyboardEvent } from 'react';
import { useLayoutEffect, useRef, useState } from 'react';
import { headingAfter } from '../model/moves.ts';

/** A row of buttons that is one Tab stop: the arrows go on along it. Each button has its place in `data-<name>`. */
export function useStop(name: 'title' | 'average' | 'column', count: number) {
  const row = useRef<HTMLDivElement>(null);
  const isMoving = useRef(false);
  const [at, setAt] = useState(0);
  const stop = Math.min(at, count - 1);
  // The button the keyboard goes to is drawn wherever it is, and the grid scrolls to it.
  useLayoutEffect(() => {
    const button = isMoving.current && row.current?.querySelector<HTMLElement>(`[data-${name}='${stop}']`);
    // Firefox shows no ring, and so no card, on a move that began with a click, unless it is told to.
    if (button) button.focus({ focusVisible: true });
    isMoving.current = false;
  }, [name, stop]);
  const onArrow = (event: KeyboardEvent) => {
    const next = headingAfter(stop, event.key, count);
    if (next === null) return;
    event.preventDefault();
    isMoving.current = true;
    setAt(next);
  };
  /** The ones to draw: those in view, and the stop. */
  const withStop = (drawn: readonly number[]): readonly number[] =>
    stop < 0 || drawn.includes(stop) ? drawn : [...drawn, stop];
  return { row, stop, onStop: setAt, onArrow, withStop };
}
