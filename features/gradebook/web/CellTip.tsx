import type { RefObject } from 'react';
import { useLayoutEffect, useRef } from 'react';
import { COLUMN } from '../model/gridSize.ts';
import css from './CellTip.module.css';
import type { Tip } from './useTip.ts';

const GAP = 6;

/** A few words under a cell, or over it: a refusal, or where there is no room below. */
export function CellTip(props: {
  readonly tip: Tip;
  readonly box: RefObject<HTMLElement | null>;
  readonly names: number;
  readonly head: number;
  readonly row: number;
}) {
  const { box, names, head, row } = props;
  const { words, place, isRefusal } = props.tip;
  const tip = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const [bubble, view] = [tip.current, box.current];
    if (!bubble || !view) return;
    const middle = names + place.column * COLUMN + COLUMN / 2 - bubble.offsetWidth / 2;
    const most = view.scrollLeft + view.clientWidth - bubble.offsetWidth - 8;
    const top = head + place.row * row;
    const hasRoom = !isRefusal && top + row + GAP + bubble.offsetHeight <= view.scrollTop + view.clientHeight;
    bubble.style.left = `${Math.max(view.scrollLeft + 8, Math.min(middle, most))}px`;
    bubble.style.top = `${hasRoom ? top + row + GAP : top - GAP - bubble.offsetHeight}px`;
  }, [box, names, head, row, place, words, isRefusal]);
  return (
    <div ref={tip} role="status" className={css['tip']}>
      {words}
    </div>
  );
}
