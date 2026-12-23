import type { GraderCard } from '../model/cards.ts';
import { LABELS } from '../model/labels.ts';
import css from './LevelPick.module.css';

/** The levels in one bar. The chosen one has its − and + beside its name. */
export function LevelPick(props: {
  readonly card: GraderCard;
  readonly isLocked: boolean;
  readonly onPick: (key: number) => void;
  readonly onSign: (sign: -1 | 1) => void;
}) {
  const { levels, signs, barLabel } = props.card;
  return (
    <div role="group" aria-label={barLabel} className={css['bar']}>
      {levels.map(({ key, name, short, number, level, isChosen, spoken, tip }) => (
        <div key={key} className={css['level']} data-level={isChosen ? level : undefined}>
          <button
            type="button"
            className={css['pick']}
            aria-pressed={isChosen}
            aria-label={spoken}
            aria-disabled={props.isLocked}
            title={tip}
            onClick={() => props.onPick(key)}
          >
            {number && <b>{number}</b>}
            <span className={css['name']} data-name={short}>
              {name}
            </span>
          </button>
          {isChosen && signs && (
            <span role="group" aria-label={signs.label} className={css['signs']}>
              <Sign {...signs.minus} words={LABELS.lower} onPress={() => props.onSign(-1)} />
              <Sign {...signs.plus} words={LABELS.higher} onPress={() => props.onSign(1)} />
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

const Sign = (props: {
  readonly label: string;
  readonly isOn: boolean;
  readonly isOff: boolean;
  readonly words: string;
  readonly onPress: () => void;
}) => (
  <button
    type="button"
    className={css['sign']}
    aria-label={props.label}
    aria-pressed={props.isOn}
    aria-disabled={props.isOff}
    title={props.label}
    onClick={props.onPress}
  >
    {props.words}
  </button>
);
