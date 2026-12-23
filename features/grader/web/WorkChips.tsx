import { useRef, useState } from 'react';
import type { Place } from '../../../ui/HoverCard.tsx';
import { centredAt, HoverCard } from '../../../ui/HoverCard.tsx';
import type { GraderWorkSide } from '../model/studentWork.ts';
import css from './WorkChips.module.css';

const GAP = 6;
const place: Place = (chip, tip) => centredAt(chip.bottom + GAP, chip, tip);

/** What came in, and how late. The first gives its whole line to the pointer, the keyboard or a tap. */
export function WorkChips({ work: { chip, late } }: { readonly work: GraderWorkSide }) {
  const button = useRef<HTMLButtonElement>(null);
  const [isOpen, setOpen] = useState(false);
  return (
    <>
      {chip && (
        <button
          ref={button}
          type="button"
          className={css['chip']}
          aria-label={chip.line}
          onPointerEnter={() => setOpen(true)}
          onPointerLeave={({ pointerType }) => pointerType === 'mouse' && setOpen(false)}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onClick={() => setOpen(true)}
        >
          {chip.words}
        </button>
      )}
      {late && <span className={css['late']}>{late}</span>}
      {chip && isOpen && (
        <HoverCard
          look="tip"
          className={css['line']}
          on={() => button.current}
          place={place}
          onGone={() => setOpen(false)}
        >
          {chip.line}
        </HoverCard>
      )}
    </>
  );
}
