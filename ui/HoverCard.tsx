import type { ReactNode } from 'react';
import { useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import css from './HoverCard.module.css';

const EDGE = 8;

/** Where a card goes in the window, by what it is about. */
export type Place = (on: DOMRect, card: HTMLElement) => { readonly left: number; readonly top: number };

/** The nearest to `at` that keeps something of that size clear of the window's edges. */
const inside = (at: number, size: number, room: number) => Math.max(EDGE, Math.min(at, room - size - EDGE));

/** Centred on what it is about, with its top at `top`, and always inside the window. */
export const centredAt = (top: number, on: DOMRect, card: HTMLElement): ReturnType<Place> => ({
  left: inside(on.left + on.width / 2 - card.offsetWidth / 2, card.offsetWidth, window.innerWidth),
  top: inside(top, card.offsetHeight, window.innerHeight),
});

/** A card, or a dark tip, about what the pointer or the keyboard is on. Escape puts it away wherever the keyboard is. */
export function HoverCard(props: {
  readonly look: 'card' | 'tip';
  /** For what it is about to name it by (`aria-describedby`), so it is read out. */
  readonly id?: string;
  /** A card's own width, padding and corners. */
  readonly className?: string | undefined;
  /** Finds what it is about. */
  readonly on: () => HTMLElement | null;
  readonly place: Place;
  /** Scrolling puts it away too, unless the keyboard has just brought what it is about into view: then it goes along. */
  readonly isGoneOnScroll?: boolean;
  readonly onGone: () => void;
  readonly children: ReactNode;
}) {
  const { look, className = '', isGoneOnScroll } = props;
  const card = useRef<HTMLDivElement>(null);
  const settle = useEffectEvent(() => {
    const on = props.on();
    if (!card.current || !on) return;
    const { left, top } = props.place(on.getBoundingClientRect(), card.current);
    card.current.style.left = `${left}px`;
    card.current.style.top = `${top}px`;
  });
  const onKey = useEffectEvent(({ key }: KeyboardEvent) => key === 'Escape' && props.onGone());
  const onScroll = useEffectEvent(() => (props.on()?.matches(':focus-visible') ? settle() : props.onGone()));
  useLayoutEffect(() => settle());
  useEffect(() => {
    const [pressed, scrolled] = [(event: KeyboardEvent) => onKey(event), () => onScroll()];
    document.addEventListener('keydown', pressed);
    if (isGoneOnScroll) document.addEventListener('scroll', scrolled, true);
    return () => {
      document.removeEventListener('keydown', pressed);
      document.removeEventListener('scroll', scrolled, true);
    };
  }, [isGoneOnScroll]);
  return createPortal(
    <div ref={card} id={props.id} role="tooltip" className={`${css[look]} ${className}`}>
      {props.children}
    </div>,
    document.body,
  );
}
