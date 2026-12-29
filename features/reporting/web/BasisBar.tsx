import { useState } from 'react';
import type { BasisSwitch } from '../model/basis.ts';
import { chooseBasis } from '../model/basis.ts';
import { useSlide } from '../../../ui/useSlide.ts';
import css from './BasisBar.module.css';
import { Calendar } from './Calendar.tsx';
import { useWriting } from './writing.ts';

/** Letter Grade, IE or goals, and why the choice is there. IE with no day opens its calendar at once, and at a second
    press. */
export function BasisBar({ basis }: { readonly basis: BasisSwitch }) {
  const { desk } = useWriting();
  const [isPicking, setIsPicking] = useState(false);
  const { pill } = useSlide(basis.chosen, 'basis');
  return (
    <div className={css['bar']}>
      {basis.why.length > 0 && (
        <div className={css['why']}>
          {basis.why.map(each => (
            <p key={each}>{each}</p>
          ))}
        </div>
      )}
      <div className={css['choices']} role="radiogroup" aria-label={basis.label}>
        {basis.choices.map(({ id, name, tip }) => (
          <button
            key={id}
            type="button"
            role="radio"
            className={css['choice']}
            aria-checked={id === basis.chosen}
            data-waits={(id === 'ie' && basis.isWaiting) || undefined}
            title={tip}
            onClick={() => setIsPicking(chooseBasis(desk, id))}
          >
            {id === basis.chosen && <span ref={pill} className={css['pill']} />}
            <span className={css['words']}>{name}</span>
          </button>
        ))}
        {isPicking && <Calendar onClose={() => setIsPicking(false)} />}
      </div>
    </div>
  );
}
