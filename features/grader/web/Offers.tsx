import type { MouseEvent } from 'react';
import { Icon } from '../../../ui/Icon.tsx';
import { LABELS } from '../model/labels.ts';
import type { CommentBank, SameAs } from '../model/offers.ts';
import css from './Offers.module.css';

interface PicksProps {
  readonly picks: readonly { readonly text: string; readonly who?: string; readonly count?: string }[];
  /** The one showing in grey in the box. */
  readonly pointed: string;
  /** Hears which one the pointer or the keyboard is on, and '' as it leaves. */
  readonly onPoint: (text: string) => void;
  readonly onPick: (text: string) => void;
}

/** Comments to press, sharing one line, each cut to its part of it. */
const Picks = ({ picks, pointed, onPoint, onPick }: PicksProps) =>
  picks.map(({ text, who, count }) => (
    <button
      key={text}
      type="button"
      title={text}
      className={css['pick']}
      data-pointed={text === pointed || undefined}
      onClick={() => onPick(text)}
      onPointerEnter={() => onPoint(text)}
      onPointerLeave={() => onPoint('')}
      onFocus={() => onPoint(text)}
      onBlur={() => onPoint('')}
    >
      <span>
        {who && <b>{who}: </b>}
        {text}
      </span>
      {count && <small>{count}</small>}
    </button>
  ));

interface Props extends Omit<PicksProps, 'picks'> {
  readonly others: readonly SameAs[];
  readonly bank: CommentBank | null;
  /** Add to Bank has just put what is typed there. */
  readonly isAdded: boolean;
  /** All of the bank is open. */
  readonly isOpen: boolean;
  readonly onOpen: (button: Element) => void;
  readonly onAdd: () => void;
}

/** Same As, and the Comment Bank. */
export function Offers({ others, bank, isAdded, isOpen, onOpen, onAdd, ...picking }: Props) {
  const hasBank = bank && (bank.levels.some(({ picks }) => picks.length) || bank.canAdd);
  // The keyboard stays in the box, which would be saved and closed as it left.
  const stay = (event: MouseEvent) => event.preventDefault();
  return (
    <div role="presentation" className={css['rows']} onMouseDown={stay}>
      {others.length > 0 && (
        <div role="group" aria-label={LABELS.sameAs} className={css['row']}>
          <span className={css['label']}>{LABELS.sameAs}</span>
          <Picks picks={others} {...picking} />
        </div>
      )}
      {hasBank && (
        <div role="group" aria-label={LABELS.bank} className={css['row']}>
          <button
            type="button"
            className={css['label']}
            aria-expanded={isOpen}
            onClick={({ currentTarget }) => onOpen(currentTarget)}
          >
            {LABELS.bank}
            <Icon name="chevron" />
          </button>
          <Picks picks={bank.offers} {...picking} />
          {(bank.canAdd || isAdded) && (
            <button type="button" className={css['add']} disabled={isAdded} onClick={onAdd}>
              {isAdded && <Icon name="check" />}
              {isAdded ? LABELS.inTheBank : LABELS.addToBank}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
