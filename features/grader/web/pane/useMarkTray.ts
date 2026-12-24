import type { RefObject } from 'react';
import { useLayoutEffect, useRef } from 'react';
import { useFitBar } from './useFitBar.ts';
import type { Marking } from './useMarking.ts';
import { useMarkKeys } from './useMarkKeys.ts';

/** The tray of Mark Up's tools: how it fits, its keys, and where the keyboard goes as it comes down and goes away. */
export function useMarkTray(props: {
  readonly pane: RefObject<HTMLElement | null>;
  readonly marking: Marking;
  /** There are pages to mark. */
  readonly isOffered: boolean;
  readonly room: number;
}) {
  const { pane, marking, isOffered, room } = props;
  const tray = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const { isDown } = marking.tools;
  useFitBar(tray, isDown ? room : 0);
  useMarkKeys(pane, marking, isOffered);
  // Not as another student opens with the tools still down: the keyboard is on the grading.
  const wasDown = useRef(isDown);
  useLayoutEffect(() => {
    if (wasDown.current === isDown) return;
    wasDown.current = isDown;
    const to = isDown ? tray.current?.querySelector<HTMLElement>('[aria-pressed="true"]') : button.current;
    // What had it in the tray is gone.
    if (isDown || document.activeElement === document.body) to?.focus({ preventScroll: true });
  }, [isDown]);
  return { tray, button };
}
