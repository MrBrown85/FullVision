import type { FocusEvent, ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { Place } from '../../../ui/HoverCard.tsx';
import { centredAt, HoverCard } from '../../../ui/HoverCard.tsx';
import type { TipWords } from '../model/tips.ts';
import css from './Tip.module.css';

const PAUSE = 500;
const GAP = 6;

/** Under what it is about, or over it where there is no room. */
const place: Place = (on, card) => {
  const below = on.bottom + GAP;
  return centredAt(below + card.offsetHeight > window.innerHeight ? on.top - card.offsetHeight - GAP : below, on, card);
};

/** Says what the one thing in it is, after half a second under the pointer, or at once by the keyboard. */
export function Tip(props: {
  /** Asked when it opens, and again while it is open. */
  readonly words: () => TipWords | null;
  readonly onOpen?: () => void;
  readonly children: ReactNode;
}) {
  const around = useRef<HTMLSpanElement>(null);
  const waiting = useRef(0);
  const [isOpen, setIsOpen] = useState(false);
  useEffect(() => () => window.clearTimeout(waiting.current), []);
  const open = () => {
    props.onOpen?.();
    setIsOpen(true);
  };
  const close = () => {
    window.clearTimeout(waiting.current);
    setIsOpen(false);
  };
  const focus = ({ target }: FocusEvent) => target.matches(':focus-visible') && open();
  const words = isOpen ? props.words() : null;
  return (
    <span
      ref={around}
      className={css['around']}
      onPointerEnter={() => {
        window.clearTimeout(waiting.current);
        waiting.current = window.setTimeout(open, PAUSE);
      }}
      onPointerLeave={close}
      onPointerDown={close}
      onFocus={focus}
      onBlur={close}
    >
      {props.children}
      {words && (
        <HoverCard
          look="tip"
          className={css['tip']}
          on={() => around.current?.querySelector<HTMLElement>(':scope > *') ?? null}
          place={place}
          isGoneOnScroll
          onGone={close}
        >
          <Words {...words} />
        </HoverCard>
      )}
    </span>
  );
}

const Words = ({ title, text, list, rows, foot }: TipWords) => (
  <>
    <strong>{title}</strong>
    {text && <p>{text}</p>}
    {list.length > 0 && (
      <ul className={css['list']}>
        {list.map(line => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    )}
    {rows.map(({ name, value }) => (
      <p key={name} className={css['row']}>
        <span>{name}</span> <span>{value}</span>
      </p>
    ))}
    {foot && <p className={css['foot']}>{foot}</p>}
  </>
);
