import { useState } from 'react';
import css from './Editor.module.css';

/** A number typed in a row's settings. Left blank, it shows what it went back to. */
export function NumberBox(props: {
  readonly id: string;
  readonly value: number;
  readonly onType: (text: string) => void;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <input
      id={props.id}
      type="number"
      min="0"
      step="0.5"
      className={css['number']}
      value={typed ?? String(props.value)}
      onChange={event => {
        setTyped(event.target.value);
        props.onType(event.target.value);
      }}
      onBlur={() => setTyped(null)}
    />
  );
}
