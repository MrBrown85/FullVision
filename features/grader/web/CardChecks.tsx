import { boxTicked } from '../model/act.ts';
import type { CardProps } from './Cards.tsx';
import css from './Cards.module.css';

/** The boxes to tick, under the level each is for. */
export function Checks({ grading, shown, cell, isLocked, card, width }: Omit<CardProps, 'hasWords'>) {
  const isNarrow = width < shown.checklistWidth;
  const levels = isNarrow ? card.levels.filter(({ checks }) => checks.length) : card.levels;
  return (
    <div className={css['checks']} data-narrow={isNarrow || undefined}>
      {levels.map(({ key, level, name, checks }) => (
        <div key={key} role="group" aria-label={name} data-level={level}>
          {isNarrow && <p className={css['level']}>{name}</p>}
          {checks.map(({ id, words, isTicked }) => (
            <label key={id} className={css['check']}>
              <input
                type="checkbox"
                data-keys="check"
                checked={isTicked}
                disabled={isLocked}
                onChange={() => grading.tell(boxTicked(cell, card.rowId, id, !isTicked))}
              />
              {words}
            </label>
          ))}
        </div>
      ))}
    </div>
  );
}
