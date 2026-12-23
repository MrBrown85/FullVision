import { useEffect, useId, useRef } from 'react';
import css from './Field.module.css';

/** A line of typing with its name above it, and what is wrong with it below. */
export function Field(props: {
  readonly label: string;
  readonly type?: 'text' | 'email' | 'password';
  readonly placeholder: string;
  /** What the browser may fill in, or a password manager save. */
  readonly fills: 'name' | 'email' | 'current-password' | 'new-password';
  readonly minLength?: number;
  readonly text: string;
  /** Has the cursor when it appears, with what is in it selected. */
  readonly isFirst?: boolean;
  /** What is wrong with what was typed. The cursor goes there when it arrives. */
  readonly problem?: string | undefined;
  readonly onType: (text: string) => void;
}) {
  const id = useId();
  const { isFirst = false, problem } = props;
  const input = useCursor(isFirst, problem);
  return (
    <div className={css['field']}>
      <label className={css['label']} htmlFor={id}>
        {props.label}
      </label>
      <input
        className={css['input']}
        id={id}
        ref={input}
        type={props.type ?? 'text'}
        placeholder={props.placeholder}
        autoComplete={props.fills}
        minLength={props.minLength}
        required
        aria-invalid={!!problem}
        aria-describedby={problem && `${id}-problem`}
        value={props.text}
        onChange={event => props.onType(event.target.value)}
      />
      {problem && (
        <p id={`${id}-problem`} className={css['problem']}>
          {problem}
        </p>
      )}
    </div>
  );
}

function useCursor(isFirst: boolean, problem: string | undefined) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!isFirst) return;
    input.current?.focus();
    input.current?.select();
  }, [isFirst]);
  useEffect(() => {
    if (problem) input.current?.focus();
  }, [problem]);
  return input;
}
