import type { ChangeEvent, FocusEvent, ReactNode } from 'react';
import { useEffect, useId, useRef } from 'react';
import css from './Field.module.css';

type Box = HTMLInputElement | HTMLTextAreaElement;

interface Props {
  readonly label: string;
  readonly type?: 'text' | 'email' | 'password' | 'date';
  readonly placeholder?: string;
  /** What the browser may fill in, or a password manager save. */
  readonly fills?: 'name' | 'email' | 'current-password' | 'new-password';
  readonly minLength?: number;
  readonly maxLength?: number;
  /** What it offers as it is typed in. Any other words can be typed. */
  readonly choices?: readonly string[];
  /** How many lines it shows, when it takes more than one. */
  readonly lines?: number;
  /** May be left empty. */
  readonly isOptional?: boolean;
  readonly hint?: ReactNode;
  readonly text: string;
  /** Has the cursor when it appears, with what is in it selected. */
  readonly isFirst?: boolean;
  /** What is wrong with what was typed. The cursor goes there when it arrives. */
  readonly problem?: string | undefined;
  /** Without it, the words are only to read. */
  readonly onType?: ((text: string) => void) | undefined;
  readonly onLeave?: (box: HTMLElement) => void;
}

/** Typing, a line or several, with its name above it. Below it, what is wrong with it and a hint. */
export function Field(props: Props) {
  const id = useId();
  const { isFirst = false, problem, lines, hint, choices } = props;
  const said = [problem && `${id}-problem`, hint && `${id}-hint`].filter(Boolean).join(' ');
  const box = {
    className: css['input'],
    id,
    ref: useCursor(isFirst, problem),
    placeholder: props.placeholder,
    autoComplete: props.fills,
    minLength: props.minLength,
    maxLength: props.maxLength,
    list: choices && `${id}-choices`,
    required: !props.isOptional,
    readOnly: !props.onType,
    'aria-invalid': !!problem,
    'aria-describedby': said || undefined,
    value: props.text,
    onChange: (event: ChangeEvent<Box>) => props.onType?.(event.target.value),
    onBlur: (event: FocusEvent<Box>) => props.onLeave?.(event.currentTarget),
  };
  return (
    <div className={css['field']}>
      <label className={css['label']} htmlFor={id}>
        {props.label}
      </label>
      {lines ? <textarea {...box} rows={lines} /> : <input {...box} type={props.type ?? 'text'} />}
      {choices && (
        <datalist id={`${id}-choices`}>
          {choices.map(choice => (
            <option key={choice}>{choice}</option>
          ))}
        </datalist>
      )}
      {problem && (
        <p id={`${id}-problem`} className={css['problem']}>
          {problem}
        </p>
      )}
      {hint && (
        <p id={`${id}-hint`} className={css['hint']}>
          {hint}
        </p>
      )}
    </div>
  );
}

function useCursor(isFirst: boolean, problem: string | undefined) {
  const input = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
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
