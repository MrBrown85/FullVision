import { useEffect, useEffectEvent } from 'react';
import { LABELS } from './labels.ts';
import css from './UndoMessage.module.css';

/** What was just done, with a button that takes it back when it can be. It goes by itself. Give each its own key. */
export function UndoMessage(props: {
  readonly words: string;
  /** In milliseconds: ten seconds when not said. */
  readonly lasts?: number;
  readonly onUndo?: (() => void) | undefined;
  readonly onGone: () => void;
}) {
  const { lasts = 10_000 } = props;
  const gone = useEffectEvent(props.onGone);
  useEffect(() => {
    const timer = setTimeout(() => gone(), lasts);
    return () => clearTimeout(timer);
  }, [lasts]);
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
