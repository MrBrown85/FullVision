import { useId } from 'react';
import type { StudentId } from '../../../data-api/ids.ts';
import { LABELS } from '../model/labels.ts';
import type { NameOffer } from '../model/pieceNames.ts';
import type { PieceShown } from '../model/split.ts';
import css from './NameBox.module.css';
import type { PieceActs } from './usePieceActs.ts';
import { useNaming } from './useNaming.ts';
import type { Split } from './useSplit.ts';

/** Whose piece it is: a few letters, then Return, and the next piece is ready. */
export function NameBox(props: {
  readonly piece: PieceShown;
  readonly split: Split;
  readonly acts: PieceActs;
  readonly onButtons: () => void;
}) {
  const { piece } = props;
  const { letters, offers, lit, ...on } = useNaming(piece, props.split, props.acts, props.onButtons);
  const id = useId();
  return (
    <div className={css['who']}>
      <input
        type="text"
        role="combobox"
        className={css['box']}
        aria-label={`Who is on piece ${piece.at + 1}`}
        aria-autocomplete="list"
        aria-expanded={offers.length > 0}
        aria-controls={`${id}-list`}
        aria-activedescendant={offers.length ? `${id}-${lit}` : undefined}
        aria-describedby={`${id}-note`}
        data-listed={piece.isFromList || undefined}
        autoComplete="off"
        spellCheck={false}
        placeholder={LABELS.typeName}
        value={letters}
        onFocus={event => event.currentTarget.select()}
        onChange={event => on.onType(event.target.value)}
        onBlur={on.onLeave}
        onKeyDown={on.onKey}
      />
      <Offers id={id} offers={offers} lit={lit} onTake={on.onTake} />
      <p id={`${id}-note`} className={css['note']} data-twice={piece.isTwice || undefined}>
        {piece.note}
      </p>
    </div>
  );
}

function Offers(props: {
  readonly id: string;
  readonly offers: readonly NameOffer[];
  readonly lit: number;
  readonly onTake: (studentId: StudentId) => void;
}) {
  const { id, offers, lit } = props;
  return (
    <div id={`${id}-list`} className={css['list']} role="listbox" aria-label={LABELS.students} hidden={!offers.length}>
      {offers.map(({ studentId, words, on }, at) => (
        <div
          key={studentId}
          id={`${id}-${at}`}
          className={css['offer']}
          role="option"
          tabIndex={-1}
          aria-selected={at === lit}
          // The box keeps the keyboard.
          onPointerDown={event => {
            event.preventDefault();
            props.onTake(studentId);
          }}
        >
          {words} {on && <span className={css['on']}>{on}</span>}
        </div>
      ))}
    </div>
  );
}
