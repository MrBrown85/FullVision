import { useRef, useState } from 'react';
import type { Place } from '../../../ui/HoverCard.tsx';
import { centredAt, HoverCard } from '../../../ui/HoverCard.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import type { Chip } from '../model/list.ts';
import css from './CardChip.module.css';

const GAP = 6;
const place: Place = (chip, tip) => centredAt(chip.bottom + GAP, chip, tip);
const ICONS = { rubric: 'rubric', missing: 'warning' } as const;

/** What a card says in a word or two. One with a tip shows it to the pointer and the keyboard, until Escape. A category's
    and a Core Competency's colours are their own. */
export function CardChip({ chip }: { readonly chip: Chip }) {
  const { look, name, about, tip, fill, words, edge } = chip;
  const on = useRef<HTMLButtonElement>(null);
  const [isTold, setTold] = useState(false);
  const [show, hide] = [() => setTold(tip !== ''), () => setTold(false)];
  return (
    <button
      type="button"
      ref={on}
      className={`${css['chip']} ${css[look]}`}
      style={{ background: fill || undefined, color: words || undefined, borderColor: edge || undefined }}
      tabIndex={tip ? undefined : -1}
      aria-label={tip ? `${name}, ${about}: ${tip}` : undefined}
      onPointerEnter={show}
      onPointerLeave={hide}
      onFocus={show}
      onBlur={hide}
      onClick={show}
    >
      {(look === 'rubric' || look === 'missing') && <Icon name={ICONS[look]} />}
      {name}
      {isTold && (
        <HoverCard look="tip" on={() => on.current} place={place} isGoneOnScroll onGone={hide}>
          <strong>{about}</strong>
          <div>{tip}</div>
        </HoverCard>
      )}
    </button>
  );
}
