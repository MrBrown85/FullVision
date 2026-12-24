import type { RefObject } from 'react';
import { useLayoutEffect, useRef } from 'react';

const still = matchMedia('(prefers-reduced-motion: reduce)');

/** Each line of a list with a `data-glide` slides from where it was to where it is, when lines fold or change places. */
export function useGlide(list: RefObject<HTMLElement | null>): void {
  const last = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const top = list.current?.getBoundingClientRect().top ?? 0;
    const now = new Map<string, number>();
    for (const line of list.current?.querySelectorAll<HTMLElement>('[data-glide]') ?? []) {
      const id = line.dataset['glide'] ?? '';
      const at = line.getBoundingClientRect().top - top;
      const from = (last.current.get(id) ?? at) - at;
      now.set(id, at);
      if (Math.abs(from) > 1 && !still.matches) {
        line.animate([{ transform: `translateY(${from}px)` }, { transform: 'none' }], {
          duration: 220,
          easing: 'cubic-bezier(0.2, 0, 0, 1)',
        });
      }
    }
    last.current = now;
  });
}
