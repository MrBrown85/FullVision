import { useEffect, useId, useRef, useState } from 'react';
import type { Place } from '../../../ui/HoverCard.tsx';
import { centredAt, HoverCard } from '../../../ui/HoverCard.tsx';
import css from './Owed.module.css';

const place: Place = (count, card) => centredAt(count.bottom + 6, count, card);

/** How much of their work is this, if any. The pointer, the keyboard or a press opens the titles. */
export function Owed({ name, titles }: { readonly name: string; readonly titles: readonly string[] }) {
  const id = useId();
  const count = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);
  useEffect(() => {
    // A finger's press elsewhere takes no focus away, so nothing else says it is over.
    const pressed = ({ target }: PointerEvent) => {
      if (target instanceof Node && !count.current?.contains(target)) close();
    };
    document.addEventListener('pointerdown', pressed);
    return () => document.removeEventListener('pointerdown', pressed);
  }, []);
  if (!titles.length) return null;
  return (
    <>
      <button
        ref={count}
        type="button"
        className={css['owed']}
        data-status={name}
        aria-describedby={isOpen ? id : undefined}
        onPointerEnter={() => setIsOpen(true)}
        onPointerLeave={({ pointerType }) => pointerType !== 'touch' && close()}
        onFocus={() => setIsOpen(true)}
        onBlur={close}
        onClick={() => setIsOpen(true)}
      >
        <b>{titles.length}</b> {name}
      </button>
      {isOpen && (
        <HoverCard
          look="card"
          id={id}
          className={css['card']}
          on={() => count.current}
          place={place}
          isGoneOnScroll
          onGone={close}
        >
          <ul>
            {titles.map((title, at) => (
              <li key={at}>{title}</li>
            ))}
          </ul>
        </HoverCard>
      )}
    </>
  );
}
