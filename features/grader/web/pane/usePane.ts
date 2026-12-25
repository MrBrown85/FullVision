import type { RefObject } from 'react';
import { useLayoutEffect, useState } from 'react';
import type { Room } from '../../model/view.ts';
import { roomToMove } from '../../model/view.ts';
import type { Hold } from './hold.ts';
import { makeHold } from './hold.ts';

/** Round the pages. */
const EDGE = 24;

export interface Pane {
  readonly hold: Hold;
  /** The room the pages have. Null until it is measured. */
  readonly room: Room | null;
  /** How far past each side the work can be moved. */
  readonly spare: Room;
}

/** Measures the pane the pages scroll in, and keeps what the teacher is looking at in its place as they change size.
    `barHeight`: the tool bar over it. `covered`: what the rubric hides of it at the right. */
export function usePane(
  pane: RefObject<HTMLElement | null>,
  { zoom, barHeight, covered }: { readonly zoom: number; readonly barHeight: number; readonly covered: number },
): Pane {
  const [hold] = useState(makeHold);
  const [size, setSize] = useState<Room | null>(null);
  useLayoutEffect(() => {
    const at = pane.current;
    if (!at) return undefined;
    const watch = new ResizeObserver(() => {
      // Work nobody has moved stays at its top.
      if (at.scrollTop || at.scrollLeft) hold.begin(at, false);
      // Its height with the sideways scroll bar a zoom brings, so the fit doesn't shift under it.
      setSize({ width: at.clientWidth, height: at.offsetHeight });
    });
    watch.observe(at);
    return () => {
      watch.disconnect();
      hold.stop();
    };
  }, [pane, hold]);
  useLayoutEffect(() => hold.settle(pane.current));
  const spare = size ? roomToMove(zoom, size) : { width: 0, height: 0 };
  // Another student's work opens at its top, in the middle.
  const isMeasured = size !== null;
  useLayoutEffect(() => {
    if (isMeasured) pane.current?.scrollTo(spare.width, spare.height);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- only as it opens: after that it stays where it is left
  }, [pane, isMeasured]);
  const room = size && {
    width: Math.max(80, size.width - 2 * EDGE - covered),
    height: Math.max(80, size.height - barHeight - 2 * EDGE),
  };
  return { hold, room, spare };
}
