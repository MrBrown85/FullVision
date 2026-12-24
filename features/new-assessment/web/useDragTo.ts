import type { PointerEvent } from 'react';
import { useRef, useState } from 'react';
import type { StudentId } from '../../../data-api/ids.ts';

/** Before a press is a drag, in pixels. */
const FAR = 4;

/** The team under the pointer: its place, null for Unassigned, undefined for none. */
function teamAt(x: number, y: number): number | null | undefined {
  const team = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-team]')?.dataset['team'];
  if (team === undefined) return undefined;
  return team === '' ? null : Number(team);
}

/** Dragging a student to another pair or group, with a mouse, a pen or a finger. */
export function useDragTo(onDrop: (id: StudentId, to: number | null) => void) {
  const [held, setHeld] = useState<{ readonly id: StudentId; readonly over: number | null | undefined } | null>(null);
  const start = useRef<{ readonly id: StudentId; readonly x: number; readonly y: number } | null>(null);
  const end = () => {
    start.current = null;
    setHeld(null);
  };
  return {
    held,
    /** For the student's chip. */
    dragOf: (id: StudentId) => ({
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        if (event.button !== 0 || (event.target instanceof Element && event.target.closest('button'))) return;
        start.current = { id, x: event.clientX, y: event.clientY };
        event.currentTarget.setPointerCapture(event.pointerId);
      },
      onPointerMove: ({ clientX, clientY }: PointerEvent<HTMLElement>) => {
        const from = start.current;
        if (!from || (!held && Math.hypot(clientX - from.x, clientY - from.y) < FAR)) return;
        const over = teamAt(clientX, clientY);
        if (!held || held.over !== over) setHeld({ id: from.id, over });
      },
      onPointerUp: () => {
        if (held && held.over !== undefined) onDrop(held.id, held.over);
        end();
      },
      onPointerCancel: end,
    }),
  };
}
