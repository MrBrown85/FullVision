import type { CSSProperties, KeyboardEvent } from 'react';
import { useRef, useState } from 'react';
import { LONGEST_NOTE } from '../../../../data-api/pageMarks.ts';
import { LABELS } from '../../model/labels.ts';
import css from './PageMarks.module.css';
import type { Marking } from './useMarking.ts';

function onKey(event: KeyboardEvent, save: () => void, drop: () => void): void {
  const isSave = event.key === 'Enter' && !event.shiftKey;
  if (!isSave && event.key !== 'Escape') return;
  event.preventDefault();
  if (isSave) save();
  else drop();
}

/** A note being written, at its pin. Return keeps it, and Escape drops it. */
export function NewNoteBox(props: {
  readonly style: CSSProperties;
  readonly marking: Marking;
  /** To the left of its pin. */
  readonly isLeft: boolean;
}) {
  const { style, marking, isLeft } = props;
  const [typed, setTyped] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  /** The box goes: the keyboard stays with the work, not on the first button of the page. */
  const leave = () => box.current?.closest('section')?.focus({ preventScroll: true });
  const save = () => {
    if (marking.saveNote(typed)) leave();
    else box.current?.focus();
  };
  const drop = () => {
    leave();
    marking.dropNote();
  };
  return (
    <div className={css['note']} style={style} data-left={isLeft || undefined} data-own-press data-keys="question">
      <div className={css['edit']}>
        <textarea
          ref={box}
          // oxlint-disable-next-line jsx-a11y/no-autofocus -- it was asked for with a press on the page
          autoFocus
          rows={3}
          aria-label={LABELS.noteTool}
          placeholder={LABELS.writeNote}
          maxLength={LONGEST_NOTE}
          value={typed}
          onChange={({ target }) => setTyped(target.value)}
          onKeyDown={event => onKey(event, save, drop)}
        />
        <button type="button" onClick={drop}>
          {LABELS.cancel}
        </button>
        <button type="button" data-main onClick={save}>
          {LABELS.saveNote}
        </button>
      </div>
    </div>
  );
}
