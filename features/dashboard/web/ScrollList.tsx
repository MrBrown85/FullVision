import type { ReactNode } from 'react';
import { Children, useId, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '../../../ui/Icon.tsx';
import css from './Competencies.module.css';

/** A list that scrolls inside its tile, with a fade at its foot while there is more below. */
export function ScrollList({ children }: { readonly children: ReactNode }) {
  const list = useRef<HTMLDivElement>(null);
  const [hasMore, setHasMore] = useState(false);
  useLayoutEffect(() => {
    const box = list.current;
    if (!box) return undefined;
    const look = () => setHasMore(box.scrollTop + box.clientHeight < box.scrollHeight - 2);
    look();
    const resized = new ResizeObserver(look);
    resized.observe(box);
    for (const child of box.children) resized.observe(child);
    box.addEventListener('scroll', look, { passive: true });
    return () => {
      resized.disconnect();
      box.removeEventListener('scroll', look);
    };
  }, []);
  return (
    <div className={css['listBox']} data-more={hasMore || undefined}>
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the arrow keys scroll it */}
      <div ref={list} className={css['list']} tabIndex={0}>
        <div>{children}</div>
      </div>
    </div>
  );
}

/** One quiet line for those with nothing yet, which opens to their names. */
export function NotCovered({ words, children }: { readonly words: string; readonly children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const names = useRef<HTMLUListElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    if (isOpen) names.current?.scrollIntoView({ block: 'nearest' });
  }, [isOpen]);
  if (!Children.count(children)) return null;
  return (
    <div className={css['quiet']}>
      <button type="button" aria-expanded={isOpen} aria-controls={id} onClick={() => setIsOpen(!isOpen)}>
        {words}
        <Icon name="next" />
      </button>
      <ul ref={names} id={id} hidden={!isOpen}>
        {children}
      </ul>
    </div>
  );
}
