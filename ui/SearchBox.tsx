import type { ReactNode } from 'react';
import { useRef } from 'react';
import { Icon } from './Icon.tsx';
import css from './SearchBox.module.css';

/** A search box, with × at its end while there is something in it. Escape clears it too. */
export function SearchBox(props: {
  readonly label: string;
  readonly placeholder: string;
  /** What × is called. */
  readonly clearLabel: string;
  readonly text: string;
  readonly onType: (text: string) => void;
  /** Escape closes something else first. */
  readonly keepsOnEscape?: boolean;
  /** A button inside its right end. */
  readonly children?: ReactNode;
}) {
  const { text, onType } = props;
  const input = useRef<HTMLInputElement>(null);
  const clear = () => {
    onType('');
    input.current?.focus();
  };
  return (
    <div className={css['field']}>
      <span className={css['glass']}>
        <Icon name="search" />
      </span>
      <input
        ref={input}
        type="text"
        className={css['input']}
        placeholder={props.placeholder}
        aria-label={props.label}
        value={text}
        onChange={event => onType(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Escape' && !props.keepsOnEscape && text) clear();
        }}
      />
      {text && (
        <button
          type="button"
          className={css['clear']}
          aria-label={props.clearLabel}
          title={props.clearLabel}
          onClick={clear}
        >
          ×
        </button>
      )}
      {props.children}
    </div>
  );
}
