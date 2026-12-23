import type { KeyboardEvent, MouseEvent, PointerEvent } from 'react';
import { memo } from 'react';
import type { GridColumn } from '../model/gridColumns.ts';
import { titleAt, titleRoom } from '../model/gridSize.ts';
import { Title } from './Title.tsx';
import css from './Titles.module.css';
import type { GridSheet } from './useChosen.ts';
import { useStop } from './useStop.ts';

/** The slanted title the pointer is on: it leans over the columns to its right. */
export function titleUnder({ target, clientX, clientY }: PointerEvent | MouseEvent, sheet: GridSheet): number | null {
  const head = target instanceof Element && target.closest('[data-titles]')?.getBoundingClientRect();
  if (!head) return null;
  const ends = sheet.columns.map(({ left, width }) => left + width);
  return titleAt(clientX - head.left - sheet.names, head.top + sheet.titles - clientY, ends);
}

/** Shift+F10. The Menu key is a right-click to the browser. */
export const isMenuKey = ({ key, shiftKey }: KeyboardEvent): boolean => shiftKey && key === 'F10';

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
  const { row, stop, onStop, onArrow, withStop } = useStop('title', columns.length);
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
      onDoubleClick={onMenu}
      onContextMenu={onMenu}
      onKeyDown={event => (isMenuKey(event) ? onMenu(event) : onArrow(event))}
    >
      {withStop(drawn).map(index => {
        const column = columns[index];
        return (
          column && (
            <Title
              key={column.key}
              assessment={column.assessment}
              column={index}
              left={props.names + column.left}
              width={column.width}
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
