import type { MouseEvent, ReactNode } from 'react';
import { useState } from 'react';
import type { RowId } from '../../../data-api/ids.ts';
import type { Cell } from '../../../data-api/marks.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { LABELS } from '../model/labels.ts';
import type { BankOffer, CommentBank } from '../model/offers.ts';
import { bankAt, withOffer, sameAs } from '../model/offers.ts';
import css from './Offers.module.css';

interface Props {
  readonly cell: Cell;
  /** Null for the Overall Comment. */
  readonly rowId: RowId | null;
  /** What the box holds. */
  readonly typed: string;
  /** Takes the box's new words. */
  readonly onTake: (text: string) => void;
  readonly onAdd: () => void;
}

/** What can be pressed instead of typing: Same As while the box is empty, and the Comment Bank. */
export function Offers({ cell, rowId, typed, onTake, onAdd }: Props) {
  const [isOpen, setOpen] = useState(false);
  const bank = bankAt(cell, rowId, typed);
  const others = rowId && !isOpen && !typed.trim() ? sameAs(cell, rowId) : [];
  // The keyboard stays in the box, which would be saved and closed as it left.
  const stay = (event: MouseEvent) => event.preventDefault();
  const take = (text: string) => {
    setOpen(false);
    onTake(text);
  };
  return (
    <div role="presentation" className={css['rows']} onMouseDown={stay}>
      {others.length > 0 && (
        <Row name={LABELS.sameAs} label={<span className={css['label']}>{LABELS.sameAs}</span>}>
          {others.map(({ who, text }) => (
            <Offer key={text} who={who} text={text} count="" onPress={() => take(text)} />
          ))}
        </Row>
      )}
      {bank && (
        <Bank
          bank={bank}
          isOpen={isOpen}
          onOpen={() => setOpen(!isOpen)}
          onAdd={onAdd}
          onPick={text => take(withOffer(typed, isOpen ? '' : bank.found, text))}
        />
      )}
    </div>
  );
}

const Row = (props: { readonly name: string; readonly label: ReactNode; readonly children: ReactNode }) => (
  <div role="group" aria-label={props.name} className={css['row']}>
    {props.label}
    <div className={css['offers']}>{props.children}</div>
  </div>
);

const Offer = (props: BankOffer & { readonly who?: string; readonly onPress: () => void }) => (
  <button type="button" title={props.text} className={css['offer']} onClick={props.onPress}>
    <span>
      {props.who && <b>{props.who}: </b>}
      {props.text}
    </span>
    {props.count && <small>{props.count}</small>}
  </button>
);

interface BankProps {
  readonly bank: CommentBank;
  readonly isOpen: boolean;
  readonly onOpen: () => void;
  readonly onAdd: () => void;
  readonly onPick: (text: string) => void;
}

/** Three of what is kept, or every one. */
function Bank({ bank, isOpen, onOpen, onAdd, onPick }: BankProps) {
  const isEmpty = !bank.levels.some(({ offers }) => offers.length);
  if (isEmpty && !bank.canAdd) return null;
  const label = (
    <button type="button" className={css['label']} title={LABELS.bankTip} aria-expanded={isOpen} onClick={onOpen}>
      {LABELS.bank}
      <Icon name="chevron" />
    </button>
  );
  const drawn = (offers: readonly BankOffer[]) =>
    offers.map(offer => <Offer key={offer.text} {...offer} onPress={() => onPick(offer.text)} />);
  return (
    <>
      <Row name={LABELS.bank} label={label}>
        {!isOpen && drawn(bank.offers)}
        {bank.canAdd && (
          <button type="button" className={css['add']} onClick={onAdd}>
            {LABELS.addToBank}
          </button>
        )}
        {bank.isKept && (
          <span role="status" className={css['kept']}>
            <Icon name="check" />
            {LABELS.inTheBank}
          </span>
        )}
      </Row>
      {isOpen && (
        <div className={css['whole']}>
          {bank.levels.map(({ name, level, offers }) => (
            <div key={name} role="group" aria-label={name || LABELS.overallComment} className={css['level']}>
              {name && <h4 data-level={level}>{name}</h4>}
              {drawn(offers)}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
