import type { CSSProperties, KeyboardEvent } from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { LONGEST_NOTE } from '../../../../data-api/pageMarks.ts';
import { LABELS } from '../../model/labels.ts';
import type { NewNote } from '../../model/markUp.ts';
import css from './PageMarks.module.css';
import type { Marking } from './useMarking.ts';

function onKey(event: KeyboardEvent, save: () => void, leave: () => void): void {
  const isSave = event.key === 'Enter' && !event.shiftKey;
  if (!isSave && event.key !== 'Escape') return;
  event.preventDefault();
  if (isSave) save();
  else leave();
}

/** Keeps what is half typed however the box goes: with the page, by Back or a closed window, or before a Return. */
function useKept(note: NewNote, { keepNote, closeNote, alsoLeave }: Marking) {
  /** Typed, and not kept yet. */
  const words = useRef('');
  const keep = useEffectEvent((): boolean => {
    const isKept = keepNote(note, words.current);
    words.current = '';
    return isKept;
  });
  const leave = useEffectEvent(() => {
    keep();
    closeNote();
  });
  useEffect(() => {
    const gone = () => void keep();
    const stop = alsoLeave(() => leave());
    // Before the outbox stops listening for this page's saves (shared/offline-queue.ts).
    window.addEventListener('pagehide', gone, { capture: true });
    return () => {
      stop();
      window.removeEventListener('pagehide', gone, { capture: true });
      gone();
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- once, for as long as the box is there
  }, []);
  return (typed: string) => {
    words.current = typed;
  };
}

/** A note being written, at its pin. Return keeps it, and so does leaving it, by Escape too. Cancel drops it. */
export function NewNoteBox(props: {
  readonly note: NewNote;
  readonly style: CSSProperties;
  readonly marking: Marking;
  /** To the left of its pin. */
  readonly isLeft: boolean;
}) {
  const { note, style, marking, isLeft } = props;
  const [typed, setTyped] = useState('');
  /** What leaving the box keeps. '' keeps nothing. */
  const hold = useKept(note, marking);
  const box = useRef<HTMLTextAreaElement>(null);
  /** The box goes: the keyboard stays with the work, not on the first button of the page. */
  const close = () => {
    box.current?.closest('section')?.focus({ preventScroll: true });
    marking.closeNote();
  };
  const drop = () => {
    hold('');
    close();
  };
  const save = () => (marking.keepNote(note, typed) ? drop() : box.current?.focus());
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
          onChange={({ target }) => {
            hold(target.value);
            setTyped(target.value);
          }}
          onKeyDown={event => onKey(event, save, close)}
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
