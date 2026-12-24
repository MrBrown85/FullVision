import type { RefObject } from 'react';
import { useEffect, useEffectEvent, useState } from 'react';
import type { WordedKey } from '../model/partList.ts';
import { moveHeading, moveStatement } from '../model/wording.ts';
import type { RowAt } from '../model/wordsAt.ts';
import { dropPlace, textAt } from '../model/wordsAt.ts';
import type { WordsActs } from './onPage.ts';
import type { Wording } from './useWords.ts';

interface Drag {
  readonly of: WordedKey;
  readonly at: RowAt;
  /** The row it would go above, null for the foot. */
  readonly next: RowAt | null;
  readonly hasMoved: boolean;
}

/** How near the edge of the pages they scroll, and how far each time, in pixels. */
const EDGE = 48;
const STEP = 14;

/** The row under the pointer: one it is over the top half of. A heading goes only above another heading. */
function nextRow(pane: HTMLElement, { of, at }: Drag, y: number): RowAt | null {
  for (const row of pane.querySelectorAll<HTMLElement>(`tr[data-row^="${of}|"]`)) {
    const [, list, i] = (row.dataset['row'] ?? '').split('|');
    const { top, height } = row.getBoundingClientRect();
    const isStop = list === 'heading' || (list === 'statement' && at.in === 'statement');
    if (isStop && y < top + height / 2) return { in: list, i: Number(i) };
  }
  return null;
}

function useDragging(
  isDragging: boolean,
  onMove: (event: PointerEvent) => void,
  onDrop: () => void,
  onCancel: () => void,
): void {
  const act = useEffectEvent((event: Event) => {
    if (event instanceof KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    } else if (event.type === 'pointerup') onDrop();
    else if (event instanceof PointerEvent) onMove(event);
  });
  useEffect(() => {
    if (!isDragging) return undefined;
    const listen = (event: Event) => act(event);
    const kinds = ['pointermove', 'pointerup', 'keydown'];
    for (const kind of kinds) addEventListener(kind, listen, true);
    return () => {
      for (const kind of kinds) removeEventListener(kind, listen, true);
    };
  }, [isDragging]);
}

/** Dragging a statement, or a heading with its statements, by its handle. Escape puts it back. */
export function useRowDrag(pane: RefObject<HTMLElement | null>, wording: Wording): Pick<WordsActs, 'grip' | 'markOf'> {
  const [drag, setDrag] = useState<Drag | null>(null);
  const drop = () => {
    setDrag(null);
    if (!drag?.hasMoved) return;
    const { of, at, next } = drag;
    const words = wording.wordsOf(of);
    const { before, group } = dropPlace(words, next);
    const moved = at.in === 'heading' ? moveHeading(words, at.i, before) : moveStatement(words, at.i, before, group);
    wording.save(of, moved, `Moved ${at.in === 'heading' ? 'the heading ' : ''}“${textAt(words, at)}”`);
  };
  const move = (event: PointerEvent) => {
    const room = pane.current;
    if (!room || !drag) return;
    const { top, bottom } = room.getBoundingClientRect();
    if (event.clientY < top + EDGE) room.scrollBy(0, -STEP);
    if (event.clientY > bottom - EDGE) room.scrollBy(0, STEP);
    setDrag({ ...drag, next: nextRow(room, drag, event.clientY), hasMoved: true });
  };
  useDragging(drag !== null, move, drop, () => setDrag(null));
  return {
    grip: (of, at) => ({
      onPointerDown: event => {
        if (event.button !== 0) return;
        event.preventDefault();
        setDrag({ of, at, next: null, hasMoved: false });
      },
    }),
    markOf: (of, at) => {
      if (drag?.of !== of) return undefined;
      if (drag.at.in === at.in && drag.at.i === at.i) return 'held';
      return drag.hasMoved && drag.next?.in === at.in && drag.next.i === at.i ? 'before' : undefined;
    },
  };
}
