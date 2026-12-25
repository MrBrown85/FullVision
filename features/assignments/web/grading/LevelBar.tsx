import { useRef } from 'react';
import type { Line } from '../../model/lines.ts';
import { isRepeatPress } from '../../../../ui/isRepeatPress.ts';
import css from './LevelBar.module.css';
import { useShortNames } from './useShortNames.ts';

/** A row's levels in one bar. The chosen one has its − and + beside its name, for a mouse; the row takes the keys. */
export function LevelBar(props: {
  readonly line: Line;
  readonly label: string;
  readonly onPick: (key: number) => void;
  readonly onSign: (sign: -1 | 1) => void;
}) {
  const { levels, signs, isLocked, isMixed } = props.line;
  const bar = useRef<HTMLDivElement>(null);
  useShortNames(bar);
  return (
    <div ref={bar} className={css['bar']} role="group" aria-label={props.label} data-locked={isLocked || undefined}>
      {levels.map(({ key, name, short, number, level, isChosen, tip }) => (
        <div
          key={key}
          className={css['level']}
          data-level={isChosen ? level : undefined}
          data-mixed={(isChosen && isMixed) || undefined}
        >
          <button
            type="button"
            className={css['pick']}
            tabIndex={-1}
            aria-label={[number, name].filter(Boolean).join(' ')}
            aria-pressed={isChosen}
            disabled={isLocked}
            title={tip}
            onClick={event => !isRepeatPress(event) && props.onPick(key)}
          >
            {number && <b>{number}</b>}
            <span className={css['name']} data-name={short}>
              {name}
            </span>
          </button>
          {isChosen && signs && (
            <span className={css['signs']}>
              <SignButton {...signs.minus} words="−" onPress={() => props.onSign(-1)} />
              <SignButton {...signs.plus} words="+" onPress={() => props.onSign(1)} />
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

const SignButton = (props: {
  readonly label: string;
  readonly isOn: boolean;
  readonly isOff: boolean;
  readonly words: string;
  readonly onPress: () => void;
}) => (
  <button
    type="button"
    className={css['sign']}
    tabIndex={-1}
    aria-label={props.label}
    aria-pressed={props.isOn}
    disabled={props.isOff}
    title={props.label}
    // The second press of a double click on a level can land here, where − and + have come up.
    onClick={event => !isRepeatPress(event) && props.onPress()}
  >
    {props.words}
  </button>
);
