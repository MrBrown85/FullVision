import type { RefObject } from 'react';
import { useLayoutEffect, useRef } from 'react';
import type { Cell } from '../../../../data-api/marks.ts';
import type { GraderTold } from '../../model/act.ts';
import { LABELS } from '../../model/labels.ts';
import { hasBank, pinBanked, wholeBank } from '../../model/offers.ts';
import type { ShownPin } from '../../model/pins.ts';
import { cardTops } from '../../model/pins.ts';
import { Drawn } from '../Drawn.tsx';
import css from './PinCards.module.css';
import { PinEditor } from './PinEditor.tsx';
import type { Pins } from './usePins.ts';

interface Props {
  readonly cell: Cell;
  readonly pins: Pins;
  /** The writing's sheet, whose words the cards are level with. */
  readonly sheet: RefObject<HTMLElement | null>;
  /** With no room beside it, they are under it. */
  readonly isUnder: boolean;
  readonly tell: (told: GraderTold | null) => void;
}

/** Puts each card level with its words, and keeps room under the sheet for those that end past it. */
function usePlaces({ sheet, isUnder }: Pick<Props, 'sheet' | 'isUnder'>) {
  const column = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const [cards, words] = [column.current, sheet.current];
    if (!cards || !words || isUnder) return undefined;
    const place = () => {
      const from = words.getBoundingClientRect().top;
      const each = [...cards.children].flatMap(card => (card instanceof HTMLElement ? [card] : []));
      const tops = cardTops(
        each.map(card => {
          const mark = words.querySelector(`mark[data-pins~="${CSS.escape(card.dataset['pin'] ?? '')}"]`);
          return { words: mark ? mark.getBoundingClientRect().top - from - 10 : 0, height: card.offsetHeight };
        }),
      );
      each.forEach((card, i) => card.style.setProperty('top', `${tops[i] ?? 0}px`));
      const [end, last] = [tops.at(-1) ?? 0, each.at(-1)];
      cards.style.setProperty('height', `${end + (last?.offsetHeight ?? 0)}px`);
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(words);
    for (const card of cards.children) watch.observe(card);
    return () => watch.disconnect();
  });
  return column;
}

/** The comments on a writing, a card for each beside its words. */
export function PinCards(props: Props) {
  const { pins, isUnder } = props;
  const column = usePlaces(props);
  return (
    <div ref={column} className={css['cards']} data-under={isUnder || undefined} role="group" aria-label={LABELS.pins}>
      {pins.shown.map(pin =>
        pins.draft && pin.id === pins.lit ? (
          <PinEditor key={pin.id} cell={props.cell} pins={pins} pin={pin} text={pins.draft.text} />
        ) : (
          <Card key={pin.id} {...props} pin={pin} />
        ),
      )}
    </div>
  );
}

function Card({ cell, pins, tell, pin }: Props & { readonly pin: ShownPin }) {
  const { id, number, text } = pin;
  const isLit = pins.lit === id;
  const canBank = isLit && hasBank(cell) && !wholeBank(cell).some(kept => kept.text === text);
  return (
    <div className={css['card']} data-pin={id} data-lit={isLit || undefined}>
      <button
        type="button"
        className={css['words']}
        aria-pressed={isLit}
        aria-label={`${LABELS.comment} ${number}: ${text}`}
        onClick={() => pins.press(id)}
      >
        <span className={css['number']}>{number}</span>
        <span>{text}</span>
      </button>
      {isLit && (
        <div className={css['row']}>
          {canBank && (
            <button type="button" className={css['bank']} onClick={() => tell(pinBanked(cell, text))}>
              {LABELS.addToBank}
            </button>
          )}
          <button
            type="button"
            className={css['icon']}
            aria-label={`${LABELS.edit} ${LABELS.comment} ${number}`}
            title={LABELS.edit}
            onClick={() => pins.edit(pin)}
          >
            <Drawn name="pen" />
          </button>
          <button
            type="button"
            className={css['icon']}
            aria-label={`${LABELS.delete} ${LABELS.comment} ${number}`}
            title={LABELS.delete}
            onClick={() => pins.remove(id)}
          >
            <Drawn name="trash" />
          </button>
        </div>
      )}
    </div>
  );
}
