import { LABELS } from '../model/labels.ts';
import type { SameAs } from '../model/offers.ts';
import css from './Offers.module.css';

interface Props {
  readonly offers: readonly SameAs[];
  readonly onTake: (text: string) => void;
}

/** Comments given to others, to press instead of typing. */
export function Offers({ offers, onTake }: Props) {
  if (!offers.length) return null;
  return (
    <div role="group" aria-label={LABELS.sameAs} className={css['offers']}>
      <span aria-hidden>{LABELS.sameAs}</span>
      {offers.map(({ who, text }) => (
        <button key={text} type="button" title={text} className={css['offer']} onClick={() => onTake(text)}>
          <b>{who}:</b> {text}
        </button>
      ))}
    </div>
  );
}
