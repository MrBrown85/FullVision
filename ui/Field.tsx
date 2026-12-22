import { useId } from 'react';
import css from './Field.module.css';

/** A line of typing with its name above it. */
export function Field(props: {
  readonly label: string;
  readonly type?: 'text' | 'email' | 'password';
  readonly placeholder: string;
  /** What the browser may fill in, or a password manager save. */
  readonly fills: 'name' | 'email' | 'current-password' | 'new-password';
  readonly minLength?: number;
  readonly text: string;
  readonly onType: (text: string) => void;
}) {
  const id = useId();
  return (
    <div className={css['field']}>
      <label className={css['label']} htmlFor={id}>
        {props.label}
      </label>
      <input
        className={css['input']}
        id={id}
        type={props.type ?? 'text'}
        placeholder={props.placeholder}
        autoComplete={props.fills}
        minLength={props.minLength}
        required
        value={props.text}
        onChange={event => props.onType(event.target.value)}
      />
    </div>
  );
}
