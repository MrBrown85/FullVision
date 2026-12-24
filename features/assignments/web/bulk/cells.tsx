import type { KeyboardEvent } from 'react';
import { useEffect, useRef } from 'react';
import { factorStepped, factorTyped } from '../../../../data-api/workChanges.ts';
import { LABELS } from '../../model/labels.ts';
import { useTypedBox } from '../useTypedBox.ts';
import css from './BulkEdit.module.css';

/** Enter saves a box and stays on it. Escape puts back what was there. */
const keysOf =
  (box: { readonly leave: () => void; readonly drop: () => void }) =>
  ({ key }: KeyboardEvent) => {
    if (key === 'Enter') box.leave();
    if (key === 'Escape') box.drop();
  };

/** A title to type over, saved when it is left. An empty one puts the old one back. */
export function TitleBox(props: {
  readonly id: string;
  readonly title: string;
  readonly onLeave: (title: string) => void;
}) {
  const box = useTypedBox(props.id, props.title, typed => typed.trim() && props.onLeave(typed.trim()));
  return (
    <input
      className={css['title']}
      aria-label={LABELS.title}
      title={props.title}
      maxLength={200}
      value={box.value}
      onChange={box.onChange}
      onBlur={box.onBlur}
      onKeyDown={keysOf(box)}
    />
  );
}

/** A day, saved when it is left and never halfway through typing one. */
export function DayBox(props: {
  readonly id: string;
  readonly label: string;
  readonly day: string;
  readonly min?: string;
  readonly isFirst?: boolean;
  /** Given what is there as it is left, changed or not, when `isFirst`: the box was opened to be answered. */
  readonly onLeave: (day: string) => void;
}) {
  const { min = '', isFirst = false, onLeave } = props;
  const input = useRef<HTMLInputElement>(null);
  const isDay = (day: string) => day === '' || (day >= (min || '1900-01-01') && day <= '9999-12-31');
  const box = useTypedBox(props.id, props.day, typed => isDay(typed) && onLeave(typed));
  useEffect(() => {
    if (isFirst) input.current?.focus();
  }, [isFirst]);
  return (
    <input
      ref={input}
      type="date"
      className={css['cell']}
      aria-label={props.label}
      min={min || undefined}
      max="9999-12-31"
      value={box.value}
      onChange={box.onChange}
      onBlur={() => {
        if (isFirst && !box.isTyped) onLeave('');
        box.onBlur();
      }}
      onKeyDown={event => {
        if (isFirst && event.key === 'Escape') onLeave('');
        keysOf(box)(event);
      }}
    />
  );
}

/** − and + go by a half. A typed Factor is kept to one decimal. */
export function FactorBox(props: {
  readonly id: string;
  readonly factor: number;
  readonly onLeave: (factor: string) => void;
}) {
  const { factor, onLeave } = props;
  const box = useTypedBox(props.id, String(factor), typed => {
    const value = factorTyped(typed);
    if (value !== null && value !== factor) onLeave(String(value));
  });
  const step = (by: -1 | 1) => () => onLeave(String(factorStepped(factor, by)));
  return (
    <span className={css['factor']}>
      <button type="button" aria-label={LABELS.lowerFactor} onClick={step(-1)}>
        −
      </button>
      <input
        inputMode="decimal"
        aria-label={LABELS.factor}
        value={box.value}
        onChange={box.onChange}
        onBlur={box.onBlur}
        onKeyDown={keysOf(box)}
      />
      <button type="button" aria-label={LABELS.raiseFactor} onClick={step(1)}>
        +
      </button>
    </span>
  );
}
