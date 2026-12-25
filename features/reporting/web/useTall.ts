import type { RefObject } from 'react';
import { useLayoutEffect, useRef } from 'react';

/** For a box to type in: it is as tall as its words. */
export function useTall(text: string): RefObject<HTMLTextAreaElement | null> {
  const box = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    if (!box.current) return;
    box.current.style.height = 'auto';
    box.current.style.height = `${box.current.scrollHeight}px`;
  }, [text]);
  return box;
}
