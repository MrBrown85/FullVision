import type { KeyboardEvent, Ref } from 'react';
import { useRef, useState } from 'react';
import type { Cell } from '../../../../data-api/marks.ts';
import { LONGEST_PIN } from '../../../../data-api/pins.ts';
import type { Spot } from '../../../../ui/PickList.tsx';
import { LABELS } from '../../model/labels.ts';
import { wholeBank } from '../../model/offers.ts';
import type { ShownPin } from '../../model/pins.ts';
import { BankList, placeBy } from '../BankList.tsx';
import { Drawn } from '../Drawn.tsx';
import css from './PinCards.module.css';
import type { Pins } from './usePins.ts';

interface Props {
  readonly cell: Cell;
  readonly pins: Pins;
  readonly pin: ShownPin;
  readonly text: string;
}

/** The card of a comment being written. */
export function PinEditor(props: Props) {
  const { cell, pins, pin } = props;
  const box = useRef<HTMLTextAreaElement>(null);
  const [list, setList] = useState<Spot | null>(null);
  const bank = wholeBank(cell);
  /** The card is done with: the keyboard stays with the work. */
  const leaving = (does: () => void) => () => {
    box.current?.closest('section')?.focus({ preventScroll: true });
    does();
  };
  const [keep, drop] = [leaving(pins.keep), leaving(pins.drop)];
  const close = (hasKeyboard: boolean) => {
    setList(null);
    if (hasKeyboard) box.current?.focus({ preventScroll: true });
  };
  return (
    <div className={css['card']} data-pin={pin.id} data-lit data-keys="question">
      <div className={css['row']}>
        <span className={css['number']}>{pin.number}</span>
        <button type="button" className={css['icon']} aria-label={LABELS.close} title={LABELS.close} onClick={drop}>
          <Drawn name="cross" />
        </button>
      </div>
      <Box {...props} ref={box} onKeyDown={event => onKey(event, keep, drop)} />
      <div className={css['row']}>
        {bank.length > 0 && (
          <button type="button" className={css['bank']} onClick={event => setList(placeBy(event.currentTarget))}>
            {LABELS.fromBank}
          </button>
        )}
        <button type="button" className={css['save']} onClick={keep}>
          {LABELS.comment}
        </button>
      </div>
      {list && (
        <BankList
          levels={[{ name: '', level: 0, picks: bank }]}
          at={list}
          onClose={close}
          onPick={picked => {
            pins.type(picked);
            close(true);
          }}
        />
      )}
    </div>
  );
}

/** Return keeps it, and Escape drops it. */
function onKey(event: KeyboardEvent, keep: () => void, drop: () => void): void {
  const isSave = event.key === 'Enter' && !event.shiftKey;
  if (!isSave && event.key !== 'Escape') return;
  event.preventDefault();
  if (isSave) keep();
  else drop();
}

interface BoxProps extends Props {
  readonly ref: Ref<HTMLTextAreaElement>;
  readonly onKeyDown: (event: KeyboardEvent) => void;
}

const Box = ({ pins, pin, text, ref, onKeyDown }: BoxProps) => (
  <textarea
    ref={ref}
    // oxlint-disable-next-line jsx-a11y/no-autofocus -- it was asked for with a press on the words
    autoFocus
    rows={3}
    maxLength={LONGEST_PIN}
    aria-label={`${LABELS.comment} ${pin.number}`}
    placeholder={LABELS.addComment}
    value={text}
    onChange={({ target }) => pins.type(target.value)}
    onFocus={({ target }) => target.setSelectionRange(target.value.length, target.value.length)}
    onKeyDown={onKeyDown}
  />
);
