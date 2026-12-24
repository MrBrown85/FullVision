import type { CSSProperties, ReactNode } from 'react';
import { useRef, useState } from 'react';
import type { Place } from '../../../ui/HoverCard.tsx';
import { centredAt, HoverCard } from '../../../ui/HoverCard.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import type { WorkChip } from '../model/list.ts';
import css from './CardChip.module.css';

const GAP = 6;
const place: Place = (chip, tip) => centredAt(chip.bottom + GAP, chip, tip);
const ICONS = { rubric: 'rubric', missing: 'warning' } as const;

/** What a card says in a word or two. A category's and a Core Competency's colours are their own. */
export function CardChip({ chip, onPress }: { readonly chip: WorkChip; readonly onPress: () => void }) {
  const { look, name, tip, fill, words, edge } = chip;
  const looks = {
    className: `${css['chip']} ${css[look]}`,
    style: { background: fill || undefined, color: words || undefined, borderColor: edge || undefined },
  };
  const says = (
    <>
      {(look === 'rubric' || look === 'missing') && <Icon name={ICONS[look]} />}
      {name}
    </>
  );
  return tip ? <TipChip chip={chip} onPress={onPress} looks={looks} says={says} /> : <span {...looks}>{says}</span>;
}

/** One that means more than it says: the pointer or the keyboard shows its tip, until Escape. A press opens the card, as
    anywhere else in its header. */
function TipChip(props: {
  readonly chip: WorkChip;
  readonly onPress: () => void;
  readonly looks: { readonly className: string; readonly style: CSSProperties };
  readonly says: ReactNode;
}) {
  const { name, about, tip } = props.chip;
  const on = useRef<HTMLButtonElement>(null);
  const [isTold, setTold] = useState(false);
  const [show, hide] = [() => setTold(true), () => setTold(false)];
  const press = () => {
    hide();
    props.onPress();
  };
  return (
    <button
      type="button"
      ref={on}
      {...props.looks}
      aria-label={`${about === name ? name : `${name}, ${about}`}: ${tip}`}
      onPointerEnter={show}
      onPointerLeave={hide}
      onFocus={show}
      onBlur={hide}
      onClick={press}
    >
      {props.says}
      {isTold && (
        <HoverCard look="tip" on={() => on.current} place={place} isGoneOnScroll onGone={hide}>
          <strong>{about}</strong>
          <div>{tip}</div>
        </HoverCard>
      )}
    </button>
  );
}
