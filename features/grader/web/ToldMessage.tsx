import type { RefObject } from 'react';
import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { ChangeId } from '../../../data-api/ids.ts';
import { UndoMessage } from '../../../ui/UndoMessage.tsx';
import { placeTold } from './toldPlace.ts';
import type { Telling, UndoOne } from './useTold.ts';

/** What the message is drawn in. The Grader takes it inside while it is open, where Tab reaches Undo. It is moved, not
    drawn again: the message outlasts the Grader, and its time goes on. */
const place = document.body.appendChild(document.createElement('div'));

/** For a part of the page that has the message in it for as long as it is there. */
export function useToldHere(): RefObject<HTMLDivElement | null> {
  const part = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!part.current) return;
    part.current.append(place);
    const stop = placeTold(part.current);
    return () => {
      stop();
      document.body.append(place);
    };
  }, []);
  return part;
}

/** "Score cleared", with its Undo, or why nothing was saved. The page draws it, in the Grader and after it. */
export function ToldMessage({ telling, onUndo }: { readonly telling: Telling; readonly onUndo: UndoOne }) {
  const { last, drop } = telling;
  const change = last?.told.change;
  const before = useRef<Element>(null);
  const key = last?.key;
  useLayoutEffect(() => {
    if (key) place.parentElement?.dispatchEvent(new Event('told'));
  }, [key]);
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
