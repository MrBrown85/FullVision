import type { RefObject } from 'react';
import { useLayoutEffect, useRef } from 'react';
import type { GridColumn } from '../model/gridColumns.ts';
import css from './CellTip.module.css';
import type { Tip } from './useTip.ts';

const GAP = 6;

/** A few words under a cell, or over it: a refusal, or where there is no room below. Sheet tells a screen reader. */
export function CellTip(props: {
  readonly tip: Tip;
  readonly box: RefObject<HTMLElement | null>;
  readonly names: number;
  readonly head: number;
  readonly row: number;
  readonly columns: readonly GridColumn[];
}) {
  const { box, names, head, row } = props;
  const { words, place, isRefusal } = props.tip;
  const tip = useRef<HTMLDivElement>(null);
  const column = props.columns[place.column];
  const centre = names + (column ? column.left + column.width / 2 : 0);
  useLayoutEffect(() => {
    const [bubble, view] = [tip.current, box.current];
    if (!bubble || !view) return;
    const middle = centre - bubble.offsetWidth / 2;
    const most = view.scrollLeft + view.clientWidth - bubble.offsetWidth - 8;
    const top = head + place.row * row;
    const hasRoom = !isRefusal && top + row + GAP + bubble.offsetHeight <= view.scrollTop + view.clientHeight;
    bubble.style.left = `${Math.max(view.scrollLeft + 8, Math.min(middle, most))}px`;
    bubble.style.top = `${hasRoom ? top + row + GAP : top - GAP - bubble.offsetHeight}px`;
  }, [box, centre, head, row, place, words, isRefusal]);
  return (
    <div ref={tip} data-tip className={css['tip']}>
      {words}
    </div>
  );
}
