import type { GraderCard } from '../model/cards.ts';
import type { GraderShown } from '../model/grader.ts';
import { levelPicked, plusMinusPicked } from '../model/act.ts';
import css from './Cards.module.css';
import { LevelPick } from './LevelPick.tsx';
import type { Grading } from './useGrader.ts';

interface Props {
  readonly grading: Grading;
  readonly shown: GraderShown;
}

/** One for each criterion or competency. */
export const Cards = (props: Props) => (
  <div className={css['cards']}>
    {props.shown.cards.map(card => (
      <Card key={card.rowId} {...props} card={card} />
    ))}
  </div>
);

function Card({ grading, shown, card }: Props & { readonly card: GraderCard }) {
  const { cell, isLocked, levelWords } = shown;
  const { tell } = grading;
  return (
    <div role="group" aria-label={card.name} tabIndex={-1} className={css['card']} data-keys="card">
      <h3 className={css['name']}>{card.name}</h3>
      <LevelPick
        card={card}
        isLocked={isLocked}
        onPick={key => tell(levelPicked(cell, card.rowId, key))}
        onSign={sign => tell(plusMinusPicked(cell, card.rowId, sign))}
      />
      {levelWords !== 'never' && (
        <div className={css['words']} data-columns={card.levels.length}>
          {card.levels.map(({ key, words, isChosen }) => (
            <p key={key} data-chosen={isChosen || undefined}>
              {words}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
