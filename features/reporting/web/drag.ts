import type { PointerEvent } from 'react';

/** Under this, in pixels, a press on the handle is not a drag. */
const LEAST = 3;
const LINE = '[data-line]';

interface Stop {
  readonly element: HTMLElement;
  readonly middle: number;
  /** The places in the comment of its first sentence and its last. */
  readonly first: number;
  readonly last: number;
}

const placesIn = (element: HTMLElement): number[] =>
  [element, ...element.querySelectorAll<HTMLElement>(LINE)].flatMap(({ dataset }) =>
    dataset['at'] === undefined ? [] : Number(dataset['at']),
  );

/** What the sentence can pass: the others of its list, or, alone in its own, the lists beside it. */
function stopsBeside(lifted: HTMLElement): readonly Stop[] {
  const list = lifted.closest('[data-list]');
  const own = [...(list?.querySelectorAll<HTMLElement>(LINE) ?? [])];
  const lists = [...(lifted.closest('[data-lists]')?.querySelectorAll<HTMLElement>('[data-list]') ?? [])];
  const isAlone = own.length < 2;
  const beside = isAlone ? lists.filter(each => each !== list && each.querySelector(LINE)) : own;
  return beside
    .filter(each => each !== lifted)
    .map(element => {
      const { top, height } = element.getBoundingClientRect();
      const places = placesIn(element);
      return { element, middle: top + height / 2, first: Math.min(...places), last: Math.max(...places) };
    });
}

/** The others move out of the way, which leaves a slot where the sentence will land. */
function makeRoom(stops: readonly Stop[], lifted: DOMRect, middle: number): void {
  const start = lifted.top + lifted.height / 2;
  for (const { element, middle: own } of stops) {
    const isPassedDown = own > start && middle > own;
    const isPassedUp = own < start && middle < own;
    const by = isPassedDown ? -lifted.height : isPassedUp ? lifted.height : 0;
    element.style.transition = 'transform calc(200ms * var(--move, 1)) var(--motion-ease)';
    element.style.transform = by ? `translateY(${by}px)` : '';
  }
}

/** Where it was let go: the last one it passed. Null when it passed none. */
function passed(stops: readonly Stop[], start: number, middle: number): number | null {
  const down = stops.filter(({ middle: own }) => own > start && middle > own);
  const up = stops.filter(({ middle: own }) => own < start && middle < own);
  return down.at(-1)?.last ?? up[0]?.first ?? null;
}

function dragFrom(grip: HTMLElement, from: number, onMove: (to: number) => void): void {
  const lifted = grip.closest<HTMLElement>(LINE);
  if (!lifted) return;
  const box = lifted.getBoundingClientRect();
  const stops = stopsBeside(lifted);
  const start = box.top + box.height / 2;
  const listening = new AbortController();
  const { signal } = listening;
  let at = from;
  let isDrag = false;
  const settle = () => {
    listening.abort();
    delete lifted.dataset['lifted'];
    for (const element of [lifted, ...stops.map(stop => stop.element)]) {
      element.style.transform = '';
      element.style.transition = '';
    }
  };
  const move = ({ clientY }: globalThis.PointerEvent) => {
    at = clientY;
    isDrag ||= Math.abs(at - from) >= LEAST;
    if (!isDrag) return;
    lifted.dataset['lifted'] = '';
    lifted.style.transform = `translateY(${at - from}px)`;
    makeRoom(stops, box, start + at - from);
  };
  const drop = () => {
    settle();
    const to = isDrag ? passed(stops, start, start + at - from) : null;
    if (to !== null) onMove(to);
  };
  const cancel = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    settle();
  };
  document.addEventListener('pointermove', move, { signal });
  document.addEventListener('pointerup', drop, { signal });
  document.addEventListener('pointercancel', settle, { signal });
  document.addEventListener('keydown', cancel, { signal, capture: true });
}

/** Lifts a sentence by its handle. It follows the pointer, by touch too, and moves once it is let go. */
export function beginDrag(event: PointerEvent<HTMLElement>, onMove: (to: number) => void): void {
  if (event.button !== 0) return;
  event.preventDefault();
  event.currentTarget.focus();
  dragFrom(event.currentTarget, event.clientY, onMove);
}
