import type { FocusEvent, MouseEvent, PointerEvent } from 'react';
import { useState } from 'react';

/** The Class Average an event is on. */
export const averageUnder = ({ target }: MouseEvent | FocusEvent): HTMLElement | null =>
  target instanceof Element ? target.closest<HTMLElement>('[data-average]') : null;

/** The card on a Class Average, at once: under the pointer, or on the one the keyboard is on. */
export function useAverageCard() {
  const [on, setOn] = useState<HTMLElement | null>(null);
  const close = () => setOn(null);
  return {
    on,
    close,
    hands: {
      onPointerOver: (event: PointerEvent) => setOn(event.pointerType === 'touch' ? null : averageUnder(event)),
      onPointerLeave: close,
      onFocus: (event: FocusEvent) => {
        const cell = averageUnder(event);
        if (cell?.matches(':focus-visible')) setOn(cell);
      },
      onBlur: close,
    },
  };
}
