import { useRef } from 'react';
import { createPortal } from 'react-dom';
import type { ChangeId } from '../../../data-api/ids.ts';
import { UndoMessage } from '../../../ui/UndoMessage.tsx';
import css from './ToldMessage.module.css';
import type { Telling, UndoOne } from './useTold.ts';

/** "Score cleared", with its Undo, or why nothing was saved. The page draws it, over the Grader and after it. */
export function ToldMessage({ telling, onUndo }: { readonly telling: Telling; readonly onUndo: UndoOne }) {
  const { last, drop } = telling;
  const change = last?.told.change;
  const before = useRef<Element>(null);
  const undo = (one: ChangeId) => {
    onUndo(one);
    if (before.current instanceof HTMLElement) before.current.focus({ preventScroll: true });
  };
  return createPortal(
    // React Aria's own mark for what stays in reach over an open dialog. It looks for it as the dialog opens.
    <div
      className={css['over']}
      data-react-aria-top-layer="true"
      onFocus={event => (before.current = event.relatedTarget)}
    >
      {last && (
        <UndoMessage
          key={last.key}
          words={last.told.words}
          lasts={last.told.lasts}
          onUndo={change ? () => undo(change) : undefined}
          onGone={drop}
        />
      )}
    </div>,
    document.body,
  );
}
