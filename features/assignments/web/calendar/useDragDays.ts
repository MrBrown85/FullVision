import type { PointerEvent } from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { CalendarPiece } from '../../model/calendarLayout.ts';
import type { MoveKind } from '../../model/calendarMoves.ts';

/** Under this a press is a click. */
const FAR = 4;

/** A bar or a handle being dragged, by a number of days, or empty days drawn over for a new assessment. */
export type Dragging =
  | { readonly what: 'piece'; readonly piece: CalendarPiece; readonly kind: MoveKind; readonly by: number }
  | { readonly what: 'days'; readonly from: number; readonly to: number };

interface Pressed {
  readonly x: number;
  readonly y: number;
  readonly day: number;
  readonly piece: { readonly piece: CalendarPiece; readonly kind: MoveKind } | null;
}

function dayAt(x: number, y: number): number | null {
  for (const element of document.elementsFromPoint(x, y))
    if (element instanceof HTMLElement && element.dataset['day']) return Number(element.dataset['day']);
  return null;
}

/** Dragging on the month, with a mouse or a finger. Letting go outside it, Escape, or leaving the window changes nothing.
    A finger scrolls the page from an empty day, so only a mouse or a pencil draws days. */
export function useDragDays(props: {
  readonly onMove: (piece: CalendarPiece, kind: MoveKind, by: number) => void;
  readonly onDraw: (from: number, to: number) => void;
}) {
  const [dragging, setDragging] = useState<Dragging | null>(null);
  const [at, setAt] = useState({ x: 0, y: 0 });
  const pressed = useRef<Pressed>(null);
  /** The click a drag ends with is not one. */
  const wasDrag = useRef(false);
  const stop = () => {
    pressed.current = null;
    setDragging(null);
  };
  useLeaving(dragging !== null, stop);
  const begin = (piece: Pressed['piece']) => (event: PointerEvent<HTMLElement>) => {
    wasDrag.current = false;
    const day = dayAt(event.clientX, event.clientY);
    if (event.button !== 0 || day === null || (!piece && event.pointerType === 'touch')) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    pressed.current = { x: event.clientX, y: event.clientY, day, piece };
  };
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const start = pressed.current;
    if (!start) return;
    if (!dragging && Math.hypot(event.clientX - start.x, event.clientY - start.y) < FAR) return;
    wasDrag.current = true;
    setAt({ x: event.clientX, y: event.clientY });
    const day = dayAt(event.clientX, event.clientY);
    if (day === null) return setDragging(null);
    setDragging(draggedTo(start, day));
    return undefined;
  };
  const onPointerUp = () => {
    stop();
    if (dragging?.what === 'days') props.onDraw(dragging.from, dragging.to);
    else if (dragging) props.onMove(dragging.piece, dragging.kind, dragging.by);
  };
  const handlers = (piece: Pressed['piece']) => ({
    onPointerDown: begin(piece),
    onPointerMove,
    onPointerUp,
    onPointerCancel: stop,
  });
  return { dragging, at, handlers, isClick: () => !wasDrag.current };
}

export type DragDays = ReturnType<typeof useDragDays>;

function draggedTo({ day: from, piece }: Pressed, day: number): Dragging {
  if (!piece) return { what: 'days', from: Math.min(from, day), to: Math.max(from, day) };
  // The open end of a bar with no due date is given one: the day under the pointer.
  const by = piece.kind === 'setDue' ? day - piece.piece.a : day - from;
  return { what: 'piece', ...piece, by };
}

function useLeaving(isOn: boolean, onLeave: () => void): void {
  const leave = useEffectEvent(onLeave);
  useEffect(() => {
    if (!isOn) return undefined;
    const press = ({ key }: KeyboardEvent) => key === 'Escape' && leave();
    const blur = () => leave();
    document.addEventListener('keydown', press);
    window.addEventListener('blur', blur);
    return () => {
      document.removeEventListener('keydown', press);
      window.removeEventListener('blur', blur);
    };
  }, [isOn]);
}
