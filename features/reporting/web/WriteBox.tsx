import type { KeyboardEvent, ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { LABELS } from '../model/labels.ts';
import css from './WriteBox.module.css';

/** "Write a sentence". What is typed isn't in the comment until Enter or Add. */
export function WriteBox(props: {
  readonly addName?: string;
  readonly onAdd: (text: string) => void;
  readonly onClose: () => void;
  readonly children?: ReactNode;
}) {
  const [text, setText] = useState('');
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => box.current?.focus(), []);
  const add = () => {
    if (!text.trim()) return;
    props.onAdd(text);
    props.onClose();
  };
  const press = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Enter') add();
    else props.onClose();
  };
  return (
    <div className={css['write']}>
      <input
        ref={box}
        type="text"
        className={css['text']}
        aria-label={LABELS.yourSentence}
        placeholder={LABELS.writeSentence}
        value={text}
        onChange={event => setText(event.target.value)}
        onKeyDown={press}
      />
      {props.children}
      <button type="button" className={css['cancel']} onClick={props.onClose}>
        {LABELS.cancel}
      </button>
      <button type="button" className={css['add']} disabled={!text.trim()} onClick={add}>
        {props.addName ?? LABELS.add}
      </button>
    </div>
  );
}
