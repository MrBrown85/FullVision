import type { PointerEvent } from 'react';
import { useRef, useState } from 'react';

/** Before a press is a drag, in pixels. */
const FAR = 4;

/** What a place that takes something dragged is marked with: `data-place`, its name. Undefined over none. */
const placeAt = (x: number, y: number): string | undefined =>
  document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-place]')?.dataset['place'];

/** Dragging something, by its id, to one of several places with a mouse, a pen or a finger. */
export function useDragTo<Id extends string>(onDrop: (id: Id, place: string) => void) {
  const [held, setHeld] = useState<{ readonly id: Id; readonly over: string | undefined } | null>(null);
  const start = useRef<{ readonly id: Id; readonly x: number; readonly y: number } | null>(null);
  const end = () => {
    start.current = null;
    setHeld(null);
  };
  return {
    held,
    /** For what is dragged. A press on a button in it is the button's. */
    dragOf: (id: Id) => ({
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        if (event.button !== 0 || (event.target instanceof Element && event.target.closest('button'))) return;
        start.current = { id, x: event.clientX, y: event.clientY };
        event.currentTarget.setPointerCapture(event.pointerId);
      },
      onPointerMove: ({ clientX, clientY }: PointerEvent<HTMLElement>) => {
        const from = start.current;
        if (!from || (!held && Math.hypot(clientX - from.x, clientY - from.y) < FAR)) return;
        const over = placeAt(clientX, clientY);
        if (!held || held.over !== over) setHeld({ id: from.id, over });
      },
      onPointerUp: () => {
        if (held?.over !== undefined) onDrop(held.id, held.over);
        end();
      },
      onPointerCancel: end,
    }),
  };
}
