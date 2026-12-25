import type { RefObject } from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { keepOnDevice, readDevice } from '../../../data-api/devicePrefs.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { PaperSize } from '../model/sides.ts';
import type { ReportsView, Zoom } from '../model/zoom.ts';
import { held, scaleFor, sidesAcross, zoomFrom } from '../model/zoom.ts';

type Pane = RefObject<HTMLElement | null>;

/** How large the pane is, inside its edges, and again whenever that changes. */
function useRoom(pane: Pane) {
  const [room, setRoom] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const at = pane.current;
    if (!at) return undefined;
    const measure = () => {
      const { paddingLeft, paddingRight } = getComputedStyle(at);
      const width = at.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
      setRoom({ width, height: at.clientHeight - 2 * EDGE });
    };
    const watch = new ResizeObserver(measure);
    watch.observe(at);
    // Not left to the watch alone: Safari's engine says nothing of a page it isn't showing yet, and the Mac app opens on one.
    measure();
    return () => watch.disconnect();
  }, [pane]);
  return room;
}
const EDGE = 24;

/** How long after the last of a pinch before its percent is kept. */
const REST = 250;

const keyOf = (view: ReportsView) => (view === 'one' ? 'gb-report-zoom-one' : 'gb-report-zoom-all');

export function useZoom(pane: Pane, view: ReportsView, paper: PaperSize, sides: number) {
  const kept = useDoor(() => readDevice(keyOf(view)));
  const [pinched, setPinched] = useState<number | null>(null);
  const room = useRoom(pane);
  const zoom: Zoom = pinched ?? zoomFrom(kept, view);
  const at = { ...room, paper, sides };
  const scale = room.width ? scaleFor(zoom, view, at) : 0;
  const setZoom = (next: Zoom) => {
    setPinched(null);
    keepOnDevice(keyOf(view), String(next));
  };
  const pinchTo = (percent: number, isDone: boolean) => {
    if (isDone) setZoom(Math.round(held(percent, view)));
    else setPinched(held(percent, view));
  };
  const zoomAbout = useZoomAbout(pane, pinchTo);
  useWheel(pane, scale, zoomAbout);
  useGesture(pane, scale, zoomAbout);
  return { zoom, scale, glides: pinched === null, across: sidesAcross(scale, at), setZoom };
}

type ZoomAbout = (scale: number, x: number, y: number) => void;

/** Zooms with what is under the pointer kept there, and keeps the percent once it rests. */
function useZoomAbout(pane: Pane, pinchTo: (percent: number, isDone: boolean) => void): ZoomAbout {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  return (scale, x, y) => {
    const at = pane.current;
    const under =
      document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-slot]') ?? at?.querySelector('[data-slot]');
    const was = under?.getBoundingClientRect();
    flushSync(() => pinchTo(scale * 100, false));
    const now = under?.getBoundingClientRect();
    if (was?.width && now)
      at?.scrollBy({
        left: now.left + ((x - was.left) / was.width) * now.width - x,
        top: now.top + ((y - was.top) / was.height) * now.height - y,
        behavior: 'instant',
      });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => pinchTo(scale * 100, true), REST);
  };
}

/** Ctrl or ⌘ with the wheel, which is also how most browsers tell of a trackpad pinch. The browser's own zoom stays. */
function useWheel(pane: Pane, scale: number, zoomAbout: ZoomAbout): void {
  const wheel = useEffectEvent((event: WheelEvent) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const lines = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
    const by = Math.max(-40, Math.min(40, event.deltaY * lines));
    zoomAbout(scale * Math.exp(-by * 0.005), event.clientX, event.clientY);
  });
  useEffect(() => {
    const at = pane.current;
    const onWheel = (event: WheelEvent) => wheel(event);
    at?.addEventListener('wheel', onWheel, { passive: false });
    return () => at?.removeEventListener('wheel', onWheel);
  }, [pane]);
}

const figureIn = (event: Event, name: string): number => {
  const value: unknown = Reflect.get(event, name);
  return typeof value === 'number' ? value : 0;
};

/** Safari tells of a trackpad pinch in events of its own. */
function useGesture(pane: Pane, scale: number, zoomAbout: ZoomAbout): void {
  const from = useRef(1);
  const gesture = useEffectEvent((event: Event) => {
    event.preventDefault();
    if (event.type === 'gesturestart') from.current = scale;
    else
      zoomAbout(from.current * (figureIn(event, 'scale') || 1), figureIn(event, 'clientX'), figureIn(event, 'clientY'));
  });
  useEffect(() => {
    const at = pane.current;
    const onGesture = (event: Event) => gesture(event);
    at?.addEventListener('gesturestart', onGesture);
    at?.addEventListener('gesturechange', onGesture);
    return () => {
      at?.removeEventListener('gesturestart', onGesture);
      at?.removeEventListener('gesturechange', onGesture);
    };
  }, [pane]);
}
