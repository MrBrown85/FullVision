import type { MouseEvent } from 'react';
import type { StudentId } from '../../../data-api/ids.ts';
import type { GraderCard } from '../model/cards.ts';
import { isRepeatPress } from '../../../ui/isRepeatPress.ts';
import { LABELS } from '../model/labels.ts';
import css from './LevelPick.module.css';
import { usePickedAgain } from './usePickedAgain.ts';

/** The levels in one bar. The chosen one has its − and + beside its name. */
export function LevelPick(props: {
  readonly studentId: StudentId;
  readonly card: GraderCard;
  readonly isLocked: boolean;
  readonly onPick: (key: number) => void;
  readonly onSign: (sign: -1 | 1) => void;
}) {
  const { studentId, card } = props;
  const { levels, signs, barLabel } = card;
  const again = usePickedAgain(studentId);
  const press = signPress(again, props);
  return (
    <div role="group" aria-label={barLabel} className={css['bar']} onPointerDown={again.onPointerDown}>
      {levels.map(({ key, name, short, number, level, isChosen, spoken, tip }) => (
        // One place to press, though − and + come up in it: a double press on it is never two different buttons.
        <div
          key={key}
          className={css['level']}
          data-level={isChosen ? level : undefined}
          data-was={card.was?.outlined === key || undefined}
          data-one-press
        >
          <button
            type="button"
            className={css['pick']}
            aria-pressed={isChosen}
            aria-label={spoken}
            aria-disabled={props.isLocked}
            title={tip}
            onClick={event => {
              if (isRepeatPress(event)) return;
              again.note(event, key, isChosen);
              props.onPick(key);
            }}
          >
            {number && <b>{number}</b>}
            <span className={css['name']} data-name={short}>
              {name}
            </span>
          </button>
          {isChosen && signs && <Signs signs={signs} onPress={sign => press(key, sign)} />}
        </div>
      ))}
    </div>
  );
}

interface Presses {
  readonly onPick: (key: number) => void;
  readonly onSign: (sign: -1 | 1) => void;
}

/** A press on − or +, unless it is one more on the level they came up in. */
const signPress =
  (again: ReturnType<typeof usePickedAgain>, { onPick, onSign }: Presses) =>
  (key: number, sign: -1 | 1) =>
  (event: MouseEvent) => {
    if (isRepeatPress(event)) return;
    if (again.takeAgain(event, key)) onPick(key);
    else onSign(sign);
  };

const Signs = (props: {
  readonly signs: NonNullable<GraderCard['signs']>;
  readonly onPress: (sign: -1 | 1) => (event: MouseEvent) => void;
}) => (
  <span role="group" aria-label={props.signs.label} className={css['signs']}>
    <Sign {...props.signs.minus} words={LABELS.lower} onPress={props.onPress(-1)} />
    <Sign {...props.signs.plus} words={LABELS.higher} onPress={props.onPress(1)} />
  </span>
);

const Sign = (props: {
  readonly label: string;
  readonly isOn: boolean;
  readonly isOff: boolean;
  readonly words: string;
  readonly onPress: (event: MouseEvent) => void;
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
