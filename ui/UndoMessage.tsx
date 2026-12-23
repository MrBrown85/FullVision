import { useEffect, useEffectEvent } from 'react';
import { LABELS } from './labels.ts';
import css from './UndoMessage.module.css';

const SHOWN = 10_000;

/** What was just done, with a button that takes it back when it can be. It goes by itself after ten seconds. Give each its own key. */
export function UndoMessage(props: {
  readonly words: string;
  readonly onUndo?: (() => void) | undefined;
  readonly onGone: () => void;
}) {
  const gone = useEffectEvent(props.onGone);
  useEffect(() => {
    const timer = setTimeout(() => gone(), SHOWN);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div role="alert" className={css['message']}>
      <span>{props.words}</span>
      {props.onUndo && (
        <button type="button" className={css['undo']} onClick={props.onUndo}>
          {LABELS.undo}
        </button>
      )}
    </div>
  );
}
