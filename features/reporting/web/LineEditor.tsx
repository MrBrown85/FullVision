import type { KeyboardEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import { LABELS } from '../model/labels.ts';
import css from './LineEditor.module.css';

/** A line of the class's, to type. Return saves it, and Escape closes it as it was. */
export function LineEditor(props: {
  readonly label: string;
  readonly text: string;
  readonly onSave: (text: string) => void;
  readonly onClose: () => void;
}) {
  const [text, setText] = useState(props.text);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => box.current?.focus(), []);
  const [begun] = useState(props.text);
  const save = () => {
    // Nothing typed saves nothing: the line may be newer on another device.
    if (text !== begun) props.onSave(text);
    props.onClose();
  };
  const press = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return;
    event.preventDefault();
    event.stopPropagation(); // with ⌘ too: this is no place to approve from
    if (event.key === 'Enter') save();
    else props.onClose();
  };
  return (
    <div className={css['editor']}>
      <input
        ref={box}
        type="text"
        className={css['text']}
        aria-label={props.label}
        value={text}
        onChange={event => setText(event.target.value)}
        onKeyDown={press}
      />
      <button type="button" className={css['cancel']} onClick={props.onClose}>
        {LABELS.cancel}
      </button>
      <button type="button" className={css['save']} onClick={save}>
        {LABELS.saveForClass}
      </button>
    </div>
  );
}
