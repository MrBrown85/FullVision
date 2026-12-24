import { useRef, useState } from 'react';
import { Button, Dialog, DialogTrigger, Popover } from 'react-aria-components';
import type { Place } from '../../../ui/HoverCard.tsx';
import { centredAt, HoverCard } from '../../../ui/HoverCard.tsx';
import { LABELS } from '../model/labels.ts';
import css from './Owed.module.css';

const GAP = 6;
/** As many as the pointer's card has room for. It can't be scrolled from the count: a press opens them all. */
const MOST = 8;
const place: Place = (count, card) => centredAt(count.bottom + GAP, count, card);

/** How much of their work is this, if any. Pointing at it shows the titles; a press opens them, and they stay. */
export function Owed({ name, titles }: { readonly name: string; readonly titles: readonly string[] }) {
  const count = useRef<HTMLButtonElement>(null);
  const [isPointedAt, setIsPointedAt] = useState(false);
  if (!titles.length) return null;
  return (
    <DialogTrigger onOpenChange={() => setIsPointedAt(false)}>
      <Button
        ref={count}
        className={css['owed'] ?? ''}
        data-status={name}
        // Not as the pointer enters: Escape puts the list away from over it, and the titles would be back at once.
        onPointerMove={({ pointerType }) => setIsPointedAt(pointerType === 'mouse')}
        onHoverEnd={() => setIsPointedAt(false)}
      >
        <b>{titles.length}</b> {name}
      </Button>
      <Popover className={css['open'] ?? ''} placement="bottom" offset={GAP} containerPadding={8} shouldCloseOnInteractOutside={() => false}>
        <Dialog className={css['inside'] ?? ''} aria-label={`${name} ${LABELS.work}`}>
          <Titles of={titles} />
        </Dialog>
      </Popover>
      {isPointedAt && (
        <HoverCard
          look="card"
          on={() => count.current}
          place={place}
          isGoneOnScroll
          onGone={() => setIsPointedAt(false)}
        >
          <Titles
            of={titles.length > MOST ? [...titles.slice(0, MOST), `${titles.length - MOST} ${LABELS.more}`] : titles}
          />
        </HoverCard>
      )}
    </DialogTrigger>
  );
}

const Titles = ({ of }: { readonly of: readonly string[] }) => (
  <ul className={css['titles']}>
    {of.map((title, at) => (
      <li key={at}>{title}</li>
    ))}
  </ul>
);
