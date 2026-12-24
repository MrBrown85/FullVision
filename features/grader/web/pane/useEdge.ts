import type { KeyboardEvent, PointerEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { WorkView } from '../../../../data-api/workView.ts';
import type { EdgeAt } from '../../model/divider.ts';
import { edgePressed, edgeStepped, rubricWidth, widthAt } from '../../model/divider.ts';
import type { Look } from './useLook.ts';

/** How far a press on the handle moves before it is a drag: a finger's tap moves more. */
const SLOP = { mouse: 4, touch: 8 };
/** The glide's 180ms and a little room. */
const GLIDE = 240;

interface Drag {
  readonly x: number;
  readonly from: number;
  readonly slop: number;
}

/** True for a moment after a change that is eased: the rubric's place, or its other size. */
function useGlide() {
  const [glides, setGlides] = useState(false);
  useEffect(() => {
    if (!glides) return undefined;
    const timer = setTimeout(() => setGlides(false), GLIDE);
    return () => clearTimeout(timer);
  }, [glides]);
  return [glides, () => setGlides(true)] as const;
}

/** Escape during a drag puts the width back, and is no other key's. */
function useEscape(isDragging: boolean, stop: () => void) {
  const now = useRef(stop);
  useEffect(() => {
    now.current = stop;
  });
  useEffect(() => {
    if (!isDragging) return undefined;
    const press = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      now.current();
    };
    window.addEventListener('keydown', press, { capture: true });
    return () => window.removeEventListener('keydown', press, { capture: true });
  }, [isDragging]);
}

/** Where a drag of the handle has the edge, and what its presses do. */
function useDrag(from: () => number, to: (width: number) => number, onEnd: (width: number | null) => void) {
  const drag = useRef<Drag>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const stop = () => {
    drag.current = null;
    setDragged(null);
  };
  useEscape(dragged !== null, stop);
  return {
    dragged,
    handle: {
      onPointerDown: ({ button, clientX, pointerId, pointerType, currentTarget }: PointerEvent<HTMLElement>) => {
        if (button > 0) return;
        drag.current = { x: clientX, from: from(), slop: pointerType === 'touch' ? SLOP.touch : SLOP.mouse };
        currentTarget.setPointerCapture(pointerId);
      },
      onPointerMove: ({ clientX }: PointerEvent) => {
        if (!drag.current) return;
        const { x, from: was, slop } = drag.current;
        const moved = clientX - x;
        if (dragged !== null || Math.abs(moved) >= slop) setDragged(to(was - moved));
      },
      onPointerUp: () => {
        // null for a press that didn't move.
        if (drag.current) onEnd(dragged);
        stop();
      },
      onPointerCancel: stop,
    },
  };
}

/** The rubric's edge: where it is, and dragging it. `total`: the Grader's own width. */
export function useEdge(look: Look, total: number) {
  const { view, change } = look;
  const at: EdgeAt = { place: view.place ?? 'beside', total };
  const [glides, glide] = useGlide();
  const set = (changed: Partial<WorkView>) => {
    glide();
    change(changed);
  };
  const press = () => {
    const changed = edgePressed(view, at);
    set(changed);
    // The work fits what it has been given.
    if (changed.isSmall) look.openWide(view.zoom);
  };
  const width = rubricWidth(view, at);
  const { dragged, handle } = useDrag(
    () => width,
    to => widthAt(to, at),
    to => (to === null ? press() : change({ [at.place]: to })),
  );
  return {
    at,
    width: dragged ?? width,
    isDragging: dragged !== null,
    /** Its usual size, which the styles give it: they keep up with the window as it changes. */
    isLarge: dragged === null && !view.isSmall && !view[at.place],
    glides,
    toggleOver: () => set({ place: at.place === 'over' ? 'beside' : 'over' }),
    handle: {
      ...handle,
      onKeyDown: (event: KeyboardEvent) => {
        const { key } = event;
        if (key === 'ArrowLeft' || key === 'ArrowRight') change(edgeStepped(view, at, key));
        else if (key === 'Enter' || key === ' ') press();
        else return;
        event.preventDefault();
      },
    },
  };
}

export type Edge = ReturnType<typeof useEdge>;
