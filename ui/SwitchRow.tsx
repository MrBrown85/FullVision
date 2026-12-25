import type { ReactNode } from 'react';
import { useId } from 'react';
import { Switch } from './Switch.tsx';
import css from './SwitchRow.module.css';

/** A setting that is on or off, with its name before the switch. */
export function SwitchRow(props: {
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
        {props.hint && <span id={`${id}-hint`}>{props.hint}</span>}
      </span>
      <Switch id={id} describedBy={props.hint ? `${id}-hint` : undefined} isOn={props.isOn} onChange={props.onChange} />
    </div>
  );
}
