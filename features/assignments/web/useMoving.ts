import type { PointerEvent } from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { AssessmentId, ClassId, ModuleId } from '../../../data-api/ids.ts';
import { assessmentIdNow, moduleIdNow, toAssessmentId, toModuleId } from '../../../data-api/ids.ts';
import { moveModule, moveRow, moveWorkBeside, moveWorkTo, stackWork } from '../../../data-api/workOrder.ts';
import { UNGROUPED } from '../model/asked.ts';

/** What is dragged, by its grip. */
export type Moved =
  | { readonly what: 'work'; readonly id: AssessmentId; readonly isLoose: boolean }
  | { readonly what: 'module'; readonly id: ModuleId }
  /** A row of Bulk Edit: it takes a new place, and stays in its module. */
  | { readonly what: 'row'; readonly id: AssessmentId };

/** Where it would land: beside a card or a folder, into a folder, or onto a card to make a module of the two. */
interface Landing {
  readonly on: string;
  readonly how: 'before' | 'after' | 'into' | 'stack';
}

const FAR = 4;
const HOLD = 300;
const EDGE = 60;

/** Dragging a card or a folder by its grip, with a mouse or a finger. A drag begun anywhere else moves nothing. */
export function useMoving(props: {
  readonly classId: ClassId;
  /** The modules' ids, in order. */
  readonly modules: readonly string[];
  /** A module made of two cards: its name is ready to type over. */
  readonly onMade: (id: ModuleId) => void;
}) {
  const [moved, setMoved] = useState<Moved | null>(null);
  const [landing, setLanding] = useState<Landing | null>(null);
  const from = useRef<{ readonly x: number; readonly y: number; readonly moved: Moved } | null>(null);
  const held = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stop = () => {
    clearTimeout(held.current);
    from.current = null;
    setMoved(null);
    setLanding(null);
  };
  useEscape(moved !== null, stop);
  const over = (event: PointerEvent<HTMLElement>, now: Moved) => {
    const next = landingAt(event, now);
    if (next?.on === landing?.on && next?.how === landing?.how) return;
    clearTimeout(held.current);
    // Onto a card only once it is held there, so passing over one makes nothing.
    if (next?.how === 'stack') held.current = setTimeout(() => from.current && setLanding(next), HOLD);
    else setLanding(next);
  };
  const gripOf = (what: Moved) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      from.current = { x: event.clientX, y: event.clientY, moved: what };
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const start = from.current;
      if (!start) return;
      if (!moved && Math.hypot(event.clientX - start.x, event.clientY - start.y) < FAR) return;
      if (!moved) setMoved(start.moved);
      scrollNear(event);
      over(event, start.moved);
    },
    onPointerUp: () => {
      if (moved && landing) land(props, moved, landing);
      stop();
    },
    onPointerCancel: stop,
  });
  return { moved, landing, gripOf };
}

function useEscape(isOn: boolean, onEscape: () => void): void {
  const press = useEffectEvent(({ key }: KeyboardEvent) => key === 'Escape' && onEscape());
  useEffect(() => {
    if (!isOn) return undefined;
    const heard = (event: KeyboardEvent) => void press(event);
    document.addEventListener('keydown', heard);
    return () => document.removeEventListener('keydown', heard);
  }, [isOn]);
}

export type Moving = ReturnType<typeof useMoving>;

/** Near the top or the bottom of the page, it scrolls. */
function scrollNear({ currentTarget, clientY }: PointerEvent<HTMLElement>): void {
  const page = currentTarget.closest('[data-scrolls]');
  if (!page) return;
  const { top, bottom } = page.getBoundingClientRect();
  if (clientY < top + EDGE) page.scrollBy(0, -12);
  else if (clientY > bottom - EDGE) page.scrollBy(0, 12);
}

function landingAt({ clientX, clientY }: PointerEvent<HTMLElement>, moved: Moved): Landing | null {
  const under = document.elementFromPoint(clientX, clientY);
  const folder = under?.closest<HTMLElement>('[data-folder]');
  const key = folder?.dataset['folder'];
  if (moved.what === 'module') {
    if (!folder || !key || key === moved.id || key === UNGROUPED) return null;
    return { on: key, how: partOf(folder, clientY) < 0.5 ? 'before' : 'after' };
  }
  const card = under?.closest<HTMLElement>('[data-work]');
  const id = card?.dataset['work'];
  if (card && id === moved.id) return null;
  if (card && id) {
    const part = partOf(card, clientY);
    const isMiddle = part > 1 / 3 && part < 2 / 3;
    if (isMiddle && moved.what === 'work' && moved.isLoose && card.dataset['loose'] !== undefined)
      return { on: id, how: 'stack' };
    return { on: id, how: part < 0.5 ? 'before' : 'after' };
  }
  return key ? { on: key, how: 'into' } : null;
}

/** How far down it the pointer is, from 0 to 1. */
function partOf(element: HTMLElement, y: number): number {
  const { top, height } = element.getBoundingClientRect();
  return (y - top) / (height || 1);
}

function land(props: Parameters<typeof useMoving>[0], moved: Moved, { on, how }: Landing): void {
  const { classId, modules } = props;
  if (moved.what === 'module') {
    const others = modules.filter(id => id !== moved.id);
    moveModule(classId, moduleIdNow(moved.id), others.indexOf(on) + (how === 'after' ? 1 : 0));
    return;
  }
  const id = assessmentIdNow(moved.id);
  if (moved.what === 'row') return moveRow(classId, id, toAssessmentId(on), how === 'after');
  if (how === 'into') moveWorkTo(classId, [id], on === UNGROUPED ? null : toModuleId(on));
  else if (how === 'stack') {
    const made = stackWork(classId, id, toAssessmentId(on));
    if (made) props.onMade(made);
  } else moveWorkBeside(classId, id, toAssessmentId(on), how === 'after');
}
