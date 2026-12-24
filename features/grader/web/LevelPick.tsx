import type { MouseEvent } from 'react';
import { useRef } from 'react';
import type { StudentId } from '../../../data-api/ids.ts';
import type { GraderCard } from '../model/cards.ts';
import { LABELS } from '../model/labels.ts';
import css from './LevelPick.module.css';

/** A − or + this soon after its level was picked, and this near the same place, is a second press on the level: they come
    up under the pointer. From the keyboard, a click has no detail, and is never one. */
const AGAIN = { ms: 1000, px: 4, fingerPx: 10 };

const isFinger = ({ nativeEvent }: MouseEvent): boolean =>
  'pointerType' in nativeEvent && nativeEvent.pointerType === 'touch';

interface Picked {
  readonly press: MouseEvent;
  readonly key: number;
  readonly studentId: StudentId;
}

const isAgain = (press: MouseEvent, last: MouseEvent): boolean =>
  last.detail > 0 &&
  press.detail > 0 &&
  press.timeStamp - last.timeStamp < AGAIN.ms &&
  Math.hypot(press.clientX - last.clientX, press.clientY - last.clientY) <=
    (isFinger(press) ? AGAIN.fingerPx : AGAIN.px);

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
  const picked = useRef<Picked>(null);
  const press = (key: number, sign: -1 | 1) => (event: MouseEvent) => {
    const last = picked.current;
    if (last?.key === key && last.studentId === studentId && isAgain(event, last.press)) props.onPick(key);
    else props.onSign(sign);
    picked.current = null;
  };
  return (
    <div role="group" aria-label={barLabel} className={css['bar']}>
      {levels.map(({ key, name, short, number, level, isChosen, spoken, tip }) => (
        // One place to press, though − and + come up in it: a double press on it is never two different buttons.
        <div key={key} className={css['level']} data-level={isChosen ? level : undefined} data-one-press>
          <button
            type="button"
            className={css['pick']}
            aria-pressed={isChosen}
            aria-label={spoken}
            aria-disabled={props.isLocked}
            title={tip}
            onClick={event => {
              picked.current = isChosen ? null : { press: event, key, studentId };
              props.onPick(key);
            }}
          >
            {number && <b>{number}</b>}
            <span className={css['name']} data-name={short}>
              {name}
            </span>
          </button>
          {isChosen && signs && (
            <span role="group" aria-label={signs.label} className={css['signs']}>
              <Sign {...signs.minus} words={LABELS.lower} onPress={press(key, -1)} />
              <Sign {...signs.plus} words={LABELS.higher} onPress={press(key, 1)} />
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
