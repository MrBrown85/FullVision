import type { KeyboardEvent, ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import { useUnsaved } from '../../../data-api/useDoor.ts';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import { LABELS } from '../model/labels.ts';
import css from './WordsBox.module.css';

/** A box to write a goal or a reflection in, with Save and Cancel. Enter saves, Shift+Enter adds a line, and Escape
 * leaves it as it was. */
export function WordsBox(props: {
  readonly label: string;
  readonly placeholder: string;
  readonly text: string;
  readonly onType: (text: string) => void;
  /** Whether closing it would lose anything. */
  readonly isChanged: boolean;
  readonly onSave: () => void;
  readonly onCancel: () => void;
  /** Over the box. */
  readonly above?: ReactNode;
  /** After Cancel. */
  readonly more?: ReactNode;
}) {
  const { label, text, onSave, onCancel } = props;
  const box = useRef<HTMLTextAreaElement>(null);
  useUnsaved(label, props.isChanged);
  useEffect(() => box.current?.focus(), []);
  const pressed = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') onCancel();
    if (event.key !== 'Enter' || event.shiftKey) return;
    event.preventDefault();
    onSave();
  };
  return (
    <div className={css['editor']}>
      {props.above}
      <textarea
        ref={box}
        className={css['box']}
        aria-label={label}
        placeholder={props.placeholder}
        rows={3}
        value={text}
        onChange={event => props.onType(event.target.value)}
        onKeyDown={pressed}
      />
      <div className={css['foot']}>
        <button type="button" className={css['save']} onClick={onSave}>
          {LABELS.save}
        </button>
        <button type="button" className={css['cancel']} onClick={onCancel}>
          {SHARED.cancel}
        </button>
        {props.more}
      </div>
    </div>
  );
}
