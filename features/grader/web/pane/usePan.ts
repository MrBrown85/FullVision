import type { PointerEvent, RefObject } from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Point } from './hold.ts';

/** How far a press moves before it is a drag. */
const SLOP = 4;

interface Drag {
  readonly id: number;
  readonly from: Point;
  readonly left: number;
  readonly top: number;
  readonly hasMoved: boolean;
}

/** What takes a press for itself. */
const OWN = 'button:not([data-page-press]), a, input, textarea, select, [data-own-press]';
/** Words to select: a press on them is the Hand's only when Space or the Hand is asked for. */
const WORDS = '[data-sheet="writing"]';

const pointOf = ({ clientX, clientY }: PointerEvent): Point => ({ x: clientX, y: clientY });

/** Whether Space is held, which makes any tool the Hand. */
function useSpace(): boolean {
  const [isHeld, setHeld] = useState(false);
  useEffect(() => {
    const isTaken = (target: EventTarget | null) =>
      target instanceof Element && target.closest('input, textarea, button, a, [role^="menuitem"], [role="separator"]');
    const press = (event: KeyboardEvent) => {
      // A tool just picked still has the keyboard, and Space is the Hand from there too.
      const isTool = event.target instanceof Element && event.target.closest('[data-mark-tool]');
      const hasOther = event.metaKey || event.ctrlKey || event.altKey;
      if (event.key !== ' ' || hasOther || (isTaken(event.target) && !isTool)) return;
      event.preventDefault();
      setHeld(true);
    };
    const lift = ({ key }: KeyboardEvent) => key === ' ' && setHeld(false);
    const drop = () => setHeld(false);
    document.addEventListener('keydown', press);
    document.addEventListener('keyup', lift);
    window.addEventListener('blur', drop);
    return () => {
      document.removeEventListener('keydown', press);
      document.removeEventListener('keyup', lift);
      window.removeEventListener('blur', drop);
    };
  }, []);
  return isHeld;
}

/** The click that ends a drag is not one on what is under it. */
function swallowClick(): void {
  const swallow = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  document.addEventListener('click', swallow, { capture: true, once: true });
  setTimeout(() => document.removeEventListener('click', swallow, { capture: true }));
}

/** Drags the work with the pointer. `tool`: what Mark Up has in hand, '' with its tools away: then a mouse drags, and a
    finger scrolls as it always does. A finger is the Hand once an Apple Pencil has marked. */
export function usePan(pane: RefObject<HTMLElement | null>, tool: string) {
  const isSpace = useSpace();
  const drag = useRef<Drag>(null);
  const hasPencil = useRef(false);
  const isHand = isSpace || tool === 'hand';

  const isMine = (event: PointerEvent): boolean => {
    const { target, button, pointerType } = event;
    if (button > 0 || !(target instanceof Element) || target.closest(OWN)) return false;
    if (pointerType === 'pen' && tool) hasPencil.current = true;
    if (isHand) return true;
    if (tool) return pointerType === 'touch' && hasPencil.current;
    return pointerType === 'mouse' && !target.closest(WORDS);
  };
  const stop = () => {
    const last = drag.current;
    drag.current = null;
    pane.current?.removeAttribute('data-moving');
    return last;
  };
  const move = (event: PointerEvent) => {
    const [at, now] = [drag.current, pane.current];
    if (!at || !now || event.pointerId !== at.id) return;
    const [across, down] = [event.clientX - at.from.x, event.clientY - at.from.y];
    if (!at.hasMoved) {
      if (Math.abs(across) < SLOP && Math.abs(down) < SLOP) return;
      drag.current = { ...at, hasMoved: true };
      now.setAttribute('data-moving', '');
      now.setPointerCapture(at.id);
    }
    event.preventDefault();
    now.scrollTo(at.left - across, at.top - down);
  };
  return {
    isHand,
    stop,
    /** Whether the press is the Hand's: no tool has it then. */
    onDown: (event: PointerEvent): boolean => {
      const at = pane.current;
      if (!at || !isMine(event)) return false;
      const { scrollLeft: left, scrollTop: top } = at;
      drag.current = { id: event.pointerId, from: pointOf(event), left, top, hasMoved: false };
      return tool !== '' || isSpace;
    },
    onMove: move,
    onUp: () => {
      if (stop()?.hasMoved) swallowClick();
    },
  };
}

/** The fingers' spread, grown or shrunk by this, is one step of + or −. */
const PINCH = 1.25;
/** A step's glide, before the next. */
const WAIT = 260;
/** Wheel gathered for a step: a mouse's notch is about 100, a pinch comes in 2 to 10. */
const WHEEL = 50;
const LINE = 16;

/** Ctrl or ⌘ with the wheel, a trackpad's pinch, or Safari's gesture: a step of the zoom, held about the pointer. Beside the
    work they are the browser's own. */
export function useWheelZoom(pane: RefObject<HTMLElement | null>, onStep: (way: -1 | 1, at: Point) => void): void {
  const step = useEffectEvent(onStep);
  useEffect(() => {
    const at = pane.current;
    if (!at) return undefined;
    let [sum, seen, free, scale] = [0, 0, 0, 1];
    const go = (way: -1 | 1, { clientX, clientY }: { readonly clientX: number; readonly clientY: number }) => {
      free = Date.now() + WAIT;
      step(way, { x: clientX, y: clientY });
    };
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const [now, down] = [Date.now(), event.deltaY * (event.deltaMode === 1 ? LINE : 1)];
      if (now - seen > 300 || down * sum < 0 || now < free) sum = 0;
      seen = now;
      if (now < free) return;
      sum += down;
      if (Math.abs(sum) < WHEEL) return;
      go(sum < 0 ? 1 : -1, event);
      sum = 0;
    };
    const onGesture = (event: Event) => {
      if (navigator.maxTouchPoints > 0 || !('scale' in event) || typeof event.scale !== 'number') return;
      event.preventDefault();
      if (event.type === 'gesturestart') scale = event.scale;
      const grown = event.scale / scale;
      if (Date.now() < free || (grown < PINCH && grown > 1 / PINCH)) return;
      scale = event.scale;
      if (event instanceof UIEvent && 'clientX' in event && 'clientY' in event)
        go(grown > 1 ? 1 : -1, { clientX: Number(event.clientX), clientY: Number(event.clientY) });
    };
    const gestures = ['gesturestart', 'gesturechange'];
    at.addEventListener('wheel', onWheel, { passive: false });
    gestures.forEach(type => at.addEventListener(type, onGesture));
    return () => {
      at.removeEventListener('wheel', onWheel);
      gestures.forEach(type => at.removeEventListener(type, onGesture));
    };
  }, [pane]);
}
