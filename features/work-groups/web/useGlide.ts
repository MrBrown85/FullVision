import { useLayoutEffect, useRef } from 'react';

const still = matchMedia('(prefers-reduced-motion: reduce)');

/** Slides each student (`data-student`) to a new column when `order` changes; with Reduce Motion they fade in there. Give
    `list` to what holds the columns. `follow` keeps the keyboard with a student who is about to be moved. */
export function useGlide(order: string) {
  const list = useRef<HTMLDivElement>(null);
  const last = useRef<{ readonly order: string; readonly places: ReadonlyMap<string, DOMRect> } | null>(null);
  const followed = useRef<string | null>(null);
  useLayoutEffect(() => {
    const items = [...(list.current?.querySelectorAll<HTMLElement>('[data-student]') ?? [])];
    const places = new Map(items.map(item => [item.dataset['student'] ?? '', item.getBoundingClientRect()]));
    const was = last.current;
    last.current = { order, places };
    if (!was || was.order === order) return undefined;
    for (const item of items) glide(item, was.places.get(item.dataset['student'] ?? ''));
    const on = items.find(({ dataset }) => dataset['student'] === followed.current);
    followed.current = null;
    // Once the menu that moved them has closed, and given the keyboard back to a button that is gone.
    const later = setTimeout(() => on?.querySelector('button')?.focus({ preventScroll: true }));
    return () => clearTimeout(later);
  }, [order]);
  const follow = (id: string) => {
    followed.current = id;
  };
  return { list, follow };
}

function glide(item: HTMLElement, was: DOMRect | undefined): void {
  if (!was) return;
  const { left, top } = item.getBoundingClientRect();
  const [x, y] = [was.left - left, was.top - top];
  if (!x && !y) return;
  const from = still.matches ? { opacity: 0 } : { transform: `translate(${x}px, ${y}px)` };
  item.animate([from, still.matches ? { opacity: 1 } : { transform: 'none' }], {
    duration: 200,
    easing: 'cubic-bezier(0.2, 0, 0, 1)',
  });
}
