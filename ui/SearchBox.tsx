import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';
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
  /** Has the cursor when it appears. */
  readonly isFirst?: boolean;
  readonly onEnter?: () => void;
  /** Escape closes something else first. */
  readonly keepsOnEscape?: boolean;
  /** A button inside its right end. */
  readonly children?: ReactNode;
}) {
  const { text, onType, isFirst } = props;
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (isFirst) input.current?.focus();
  }, [isFirst]);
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
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) props.onEnter?.();
        }}
      />
      {text && <Clear label={props.clearLabel} onPress={clear} />}
      {props.children}
    </div>
  );
}

const Clear = ({ label, onPress }: { readonly label: string; readonly onPress: () => void }) => (
  <button type="button" className={css['clear']} aria-label={label} title={label} onClick={onPress}>
    ×
  </button>
);
