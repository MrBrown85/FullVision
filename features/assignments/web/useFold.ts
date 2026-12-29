import type { RefObject } from 'react';
import { useLayoutEffect, useRef } from 'react';

const still = matchMedia('(prefers-reduced-motion: reduce)');
const OPENING = { duration: 170, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' };
const CLOSING = { duration: 130, easing: 'cubic-bezier(0.4, 0, 1, 1)' };
const FADE = { duration: 150, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' };

const insideOf = (host: HTMLElement | null) => host?.querySelector<HTMLElement>(':scope > [data-inside]') ?? null;

/** From no height to its own. A tall one moves a window's height: the rest is below the screen. */
function growing(inside: HTMLElement): Keyframe[] {
  const { marginTop, paddingTop, paddingBottom } = getComputedStyle(inside);
  const height = `${Math.min(inside.offsetHeight, innerHeight * 1.2)}px`;
  return [
    { height: '0px', marginTop: '0px', paddingTop: '0px', paddingBottom: '0px', opacity: 0 },
    { height, marginTop, paddingTop, paddingBottom, opacity: 1 },
  ];
}

function move(inside: HTMLElement, frames: Keyframe[], time: KeyframeAnimationOptions, onEnd: () => void): void {
  inside.style.overflowY = 'clip';
  inside.animate(frames, time).onfinish = onEnd;
}

function open(inside: HTMLElement): void {
  if (still.matches) inside.animate([{ opacity: 0 }, { opacity: 1 }], FADE);
  else move(inside, growing(inside), OPENING, () => inside.style.removeProperty('overflow-y'));
}

/** What was inside is let go at once, so what was typed there is saved. A copy to look at folds away. */
function close(host: HTMLElement, copy: HTMLElement): void {
  if (still.matches) return;
  copy.inert = true;
  copy.ariaHidden = 'true';
  host.append(copy);
  move(copy, growing(copy).reverse(), CLOSING, () => copy.remove());
}

/** A card or a folder pressed open grows to its height, and one pressed shut folds back into its heading, in today's
    app's time and way (teacher/expand-motion.ts). What is under it goes with it. It gives back the press:
    Expand All, a search and a link open it at once. What it holds is marked `data-inside`. */
export function useFold(host: RefObject<HTMLElement | null>, isOpen: boolean, onPress: () => void): () => void {
  const held = useRef<{ readonly copy: Node | null } | null>(null);
  const last = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const was = held.current;
    held.current = null;
    last.current?.remove();
    last.current = null;
    if (!was || !host.current || document.hidden) return;
    const inside = insideOf(host.current);
    if (isOpen && inside) open(inside);
    if (isOpen || !(was.copy instanceof HTMLElement)) return;
    last.current = was.copy;
    close(host.current, was.copy);
  }, [host, isOpen]);
  return () => {
    held.current = { copy: isOpen ? (insideOf(host.current)?.cloneNode(true) ?? null) : null };
    onPress();
  };
}
