import type { ReactNode } from 'react';
import { useId } from 'react';
import css from './Switch.module.css';

/** A setting that is on or off, with its name before it. */
export function Switch(props: {
  readonly label: string;
  /** Under its name. */
  readonly hint?: ReactNode;
  readonly isOn: boolean;
  readonly onChange: (isOn: boolean) => void;
}) {
  const id = useId();
  return (
    <div className={css['row']}>
      <span className={css['words']}>
        <label htmlFor={id}>{props.label}</label>
        {props.hint && (
          <span id={`${id}-hint`} className={css['hint']}>
            {props.hint}
          </span>
        )}
      </span>
      <span className={css['switch']}>
        <input
          id={id}
          type="checkbox"
          role="switch"
          aria-describedby={props.hint ? `${id}-hint` : undefined}
          aria-checked={props.isOn}
          checked={props.isOn}
          onChange={event => props.onChange(event.target.checked)}
        />
        <span className={css['track']} aria-hidden="true" />
      </span>
    </div>
  );
}
