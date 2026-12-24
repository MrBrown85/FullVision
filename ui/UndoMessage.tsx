import type { RefObject } from 'react';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { focusPlace } from './focusPlace.ts';
import { LABELS } from './labels.ts';
import css from './UndoMessage.module.css';

/** What was just done, with a button that takes it back when it can be, or that does what `button` says. It goes by itself,
    but its time starts over once the pointer and the keyboard have left it. Give each its own key. */
export function UndoMessage(props: {
  readonly words: string;
  /** In milliseconds: ten seconds when not said. Null stays until its button is pressed. */
  readonly lasts?: number | null;
  readonly button?: string;
  readonly onUndo?: (() => void) | undefined;
  readonly onGone: () => void;
}) {
  const { lasts = 10_000 } = props;
  const message = useRef<HTMLDivElement>(null);
  const isHeld = useHeld(message);
  const gone = useEffectEvent(props.onGone);
  useEffect(() => {
    if (isHeld || lasts === null) return undefined;
    const timer = setTimeout(() => gone(), lasts);
    return () => clearTimeout(timer);
  }, [lasts, isHeld]);
  return (
    <div ref={message} role="alert" className={css['message']}>
      <span>{props.words}</span>
      {props.onUndo && (
        <button type="button" className={css['undo']} onClick={props.onUndo}>
          {props.button ?? LABELS.undo}
        </button>
      )}
    </div>
  );
}

/** Whether the pointer or the keyboard is on it. However it goes, the keyboard goes back to where it came from, or to the
    page when that is gone. */
function useHeld(message: RefObject<HTMLElement | null>): boolean {
  const [isUnderPointer, setIsUnderPointer] = useState(false);
  const [hasFocus, setHasFocus] = useState(false);
  // A layout effect ends while the message is still there to ask.
  useLayoutEffect(() => {
    const shown = message.current;
    if (!shown) return undefined;
    let before: EventTarget | null = null;
    shown.addEventListener('pointerenter', () => setIsUnderPointer(true));
    shown.addEventListener('pointerleave', () => setIsUnderPointer(false));
    shown.addEventListener('focusout', () => setHasFocus(false));
    shown.addEventListener('focusin', ({ relatedTarget }) => {
      setHasFocus(true);
      before = relatedTarget ?? before; // none when the window itself comes back
    });
    return () => {
      if (!shown.contains(document.activeElement)) return;
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
      if (shown.contains(document.activeElement)) focusPlace(document.querySelector('main'));
    };
  }, [message]);
  return isUnderPointer || hasFocus;
}
