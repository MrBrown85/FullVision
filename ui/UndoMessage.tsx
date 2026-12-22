import { useEffect, useEffectEvent } from 'react';
import css from './UndoMessage.module.css';

const SHOWN = 10_000;

/** What was just done, with a button that takes it back. It goes by itself after ten seconds. Give each its own key. */
export function UndoMessage(props: {
  readonly words: string;
  readonly onUndo: () => void;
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
      <button type="button" className={css['undo']} onClick={props.onUndo}>
        Undo
      </button>
    </div>
  );
}
