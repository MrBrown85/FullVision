import type { ChangeEvent, FocusEvent, KeyboardEvent, ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import css from './Field.module.css';
import { Labelled } from './Labelled.tsx';

type Box = HTMLInputElement | HTMLTextAreaElement;

interface Props {
  readonly label: string;
  readonly type?: 'text' | 'email' | 'password' | 'date';
  readonly placeholder?: string;
  /** What the browser may fill in, or a password manager save. */
  readonly fills?: 'name' | 'email' | 'current-password' | 'new-password';
  /** What a tablet's keyboard shows. */
  readonly keys?: 'decimal';
  readonly minLength?: number;
  readonly maxLength?: number;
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
  /** Escape, but not one that ends an accent or a character still being put together. */
  readonly onEscape?: () => void;
  readonly onLeave?: (box: HTMLElement) => void;
}

/** Typing, a line or several, with its name above it. Below it, what is wrong with it and a hint. */
export function Field(props: Props) {
  const { isFirst = false, problem, lines, hint } = props;
  const box = {
    className: css['input'],
    ref: useCursor(isFirst, problem),
    placeholder: props.placeholder,
    max: props.type === 'date' ? '9999-12-31' : undefined, // or a year may be typed six long
    autoComplete: props.fills,
    inputMode: props.keys,
    minLength: props.minLength,
    maxLength: props.maxLength,
    required: !props.isOptional,
    readOnly: !props.onType,
    value: props.text,
    onChange: (event: ChangeEvent<Box>) => props.onType?.(event.target.value),
    onKeyDown: ({ key, nativeEvent }: KeyboardEvent<Box>) =>
      key === 'Escape' && !nativeEvent.isComposing && props.onEscape?.(),
    onBlur: (event: FocusEvent<Box>) => props.onLeave?.(event.currentTarget),
  };
  return (
    <Labelled label={props.label} problem={problem} hint={hint}>
      {said =>
        lines ? <textarea {...box} {...said} rows={lines} /> : <input {...box} {...said} type={props.type ?? 'text'} />
      }
    </Labelled>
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
