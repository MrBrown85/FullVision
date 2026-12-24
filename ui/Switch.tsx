import css from './Switch.module.css';

/** The Switch: on or off, at once. Its words are a label around it, or `label`. */
export function Switch(props: {
  readonly id?: string;
  readonly label?: string;
  readonly isOn: boolean;
  /** Shows where it stands, and can't be pressed. */
  readonly isOff?: boolean;
  readonly describedBy?: string | undefined;
  readonly onChange: (isOn: boolean) => void;
}) {
  return (
    <input
      id={props.id}
      type="checkbox"
      role="switch"
      className={css['switch']}
      aria-label={props.label}
      aria-describedby={props.describedBy}
      aria-checked={props.isOn}
      checked={props.isOn}
      disabled={props.isOff}
      onChange={event => props.onChange(event.target.checked)}
    />
  );
}
