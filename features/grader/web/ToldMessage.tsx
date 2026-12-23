import type { RefObject } from 'react';
import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { ChangeId } from '../../../data-api/ids.ts';
import { UndoMessage } from '../../../ui/UndoMessage.tsx';
import type { Telling, UndoOne } from './useTold.ts';

/** What the message is drawn in. The Grader takes it inside while it is open, where Tab reaches Undo. It is moved, not
    drawn again: the message outlasts the Grader, and its time goes on. */
const place = document.body.appendChild(document.createElement('div'));

/** Has the message in this part of the page until the part is gone. */
export function useToldHere(part: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    part.current?.append(place);
    return () => document.body.append(place);
  }, [part]);
}

/** "Score cleared", with its Undo, or why nothing was saved. The page draws it, in the Grader and after it. */
export function ToldMessage({ telling, onUndo }: { readonly telling: Telling; readonly onUndo: UndoOne }) {
  const { last, drop } = telling;
  const change = last?.told.change;
  const before = useRef<Element>(null);
  const undo = (one: ChangeId) => {
    onUndo(one);
    if (before.current instanceof HTMLElement) before.current.focus({ preventScroll: true });
  };
  return createPortal(
    last && (
      <div onFocus={event => (before.current = event.relatedTarget)}>
        <UndoMessage
          key={last.key}
          words={last.told.words}
          lasts={last.told.lasts}
          onUndo={change ? () => undo(change) : undefined}
          onGone={drop}
        />
      </div>
    ),
    place,
  );
}
