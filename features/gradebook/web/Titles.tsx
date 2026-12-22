import type { KeyboardEvent, MouseEvent, PointerEvent } from 'react';
import { memo, useLayoutEffect, useRef, useState } from 'react';
import type { GridColumn } from '../model/gridColumns.ts';
import { titleAt, titleRoom } from '../model/gridSize.ts';
import { headingAfter } from '../model/moves.ts';
import { Title } from './Title.tsx';
import css from './Titles.module.css';
import type { GridSheet } from './useChosen.ts';

/** The slanted title the pointer is on: it leans over the columns to its right. */
export function titleUnder({ target, clientX, clientY }: PointerEvent | MouseEvent, sheet: GridSheet): number | null {
  const head = target instanceof Element && target.closest('[data-titles]')?.getBoundingClientRect();
  if (!head) return null;
  return titleAt(clientX - head.left - sheet.names, head.top + sheet.titles - clientY, sheet.columns.length);
}

const isMenuKey = ({ key, shiftKey }: KeyboardEvent): boolean => shiftKey && key === 'F10';

/** The one title Tab stops at. The arrows go on from it. */
function useStop(count: number) {
  const row = useRef<HTMLDivElement>(null);
  const isMoving = useRef(false);
  const [at, setAt] = useState(0);
  const stop = Math.min(at, count - 1);
  // The title the keyboard goes to is drawn wherever it is, and the grid scrolls to it.
  useLayoutEffect(() => {
    if (isMoving.current) row.current?.querySelector<HTMLElement>(`[data-title='${stop}']`)?.focus();
    isMoving.current = false;
  }, [stop]);
  const onArrow = (event: KeyboardEvent) => {
    const next = headingAfter(stop, event.key, count);
    if (next === null) return;
    event.preventDefault();
    isMoving.current = true;
    setAt(next);
  };
  return { row, stop, onStop: setAt, onArrow };
}

/** The slanted titles over the columns that are drawn. They are one Tab stop, and the arrows go along them. */
export const Titles = memo(function Titles(props: {
  readonly columns: readonly GridColumn[];
  readonly drawn: readonly number[];
  readonly names: number;
  readonly height: number;
  readonly lit: number | null;
  /** The column whose menu is open. */
  readonly open: number | undefined;
  readonly onMenu: (event: MouseEvent | KeyboardEvent) => void;
}) {
  const { columns, drawn, onMenu } = props;
  const { row, stop, onStop, onArrow } = useStop(columns.length);
  return (
    <div
      ref={row}
      role="row"
      tabIndex={-1}
      aria-rowindex={1}
      className={css['titles']}
      style={{ height: props.height }}
      data-titles
      onClick={onMenu}
      onContextMenu={onMenu}
      onKeyDown={event => (isMenuKey(event) ? onMenu(event) : onArrow(event))}
    >
      {(drawn.includes(stop) ? drawn : [...drawn, stop]).map(index => {
        const column = columns[index];
        return (
          column && (
            <Title
              key={column.key}
              assessment={column.assessment}
              column={index}
              left={props.names + column.left}
              room={titleRoom(props.height)}
              isLit={props.lit === index}
              isOpen={props.open === index}
              isStop={index === stop}
              onStop={onStop}
            />
          )
        );
      })}
    </div>
  );
});
