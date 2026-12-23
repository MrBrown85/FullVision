import type { KeyboardEvent, ReactNode } from 'react';
import { useState } from 'react';
import css from './WideTable.module.css';

declare module 'react' {
  interface CSSProperties {
    '--columns'?: string;
    '--first'?: string | undefined;
  }
}

export interface Column<Order extends string> {
  readonly head: string;
  /** In pixels. */
  readonly width: number;
  /** The order its heading puts the rows in. Without it, the heading is only words. */
  readonly sorts?: Order;
}

/** Whether a table has columns past its edge, and past its right edge now, for a note beside it. */
export function useSideways() {
  const [more, setMore] = useState({ any: false, right: false });
  const watch = (box: HTMLDivElement | null) => {
    if (!box) return undefined;
    const measure = () => {
      const any = box.scrollWidth > box.clientWidth + 1;
      const right = box.scrollLeft + box.clientWidth < box.scrollWidth - 1;
      setMore(was => (was.any === any && was.right === right ? was : { any, right }));
    };
    const sizes = new ResizeObserver(measure);
    sizes.observe(box);
    box.addEventListener('scroll', measure, { passive: true });
    return () => {
      sizes.disconnect();
      box.removeEventListener('scroll', measure);
    };
  };
  return { more, watch };
}

/** A list too wide for the page, typed in place. It scrolls sideways under its first two columns, and its right edge
    fades while there is more past it. Its rows are `WideRow`s, with a cell for each column. */
export function WideTable<Order extends string>(props: {
  readonly columns: readonly Column<Order>[];
  readonly order: Order;
  readonly onSort: (order: Order) => void;
  readonly sideways: ReturnType<typeof useSideways>;
  readonly isReadOnly?: boolean;
  readonly children: ReactNode;
}) {
  const { columns, order, onSort, sideways } = props;
  const widths = columns.map(({ width }) => `${width}px`);
  return (
    <div
      className={css['table']}
      data-more={sideways.more.right || undefined}
      style={{ '--columns': widths.join(' '), '--first': widths[0] }}
    >
      <div ref={sideways.watch} className={css['scroll']}>
        <div className={css['head']}>
          {columns.map(({ head, sorts }) => (
            <span key={head}>
              {sorts ? (
                <button type="button" aria-pressed={order === sorts} onClick={() => onSort(sorts)}>
                  {head}
                  {order === sorts && <span aria-hidden="true"> ↑</span>}
                </button>
              ) : (
                head
              )}
            </span>
          ))}
        </div>
        <fieldset className={css['rows']} disabled={props.isReadOnly}>
          {props.children}
        </fieldset>
      </div>
    </div>
  );
}

export const WideRow = ({ children }: { readonly children: ReactNode }) => (
  // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- the keys are the boxes' own, heard once for all
  <div className={css['row']} onKeyDown={moveAlong}>
    {children}
  </div>
);

/** Enter or ↓ goes to the same box of the next row, ↑ to the one before. A date keeps its arrows. */
function moveAlong(event: KeyboardEvent<HTMLElement>): void {
  const { key, target: box, currentTarget: row } = event;
  const by = key === 'Enter' || key === 'ArrowDown' ? 1 : Number(key === 'ArrowUp') * -1;
  const isHeld = event.shiftKey || event.altKey || event.metaKey || event.ctrlKey || event.nativeEvent.isComposing;
  if (!by || isHeld || event.defaultPrevented || !(box instanceof HTMLInputElement)) return;
  if (box.type === 'date' && key !== 'Enter') return;
  const at = [...row.children].findIndex(cell => cell.contains(box));
  const beside = by > 0 ? row.nextElementSibling : row.previousElementSibling;
  const next = beside?.children[at]?.querySelector('input');
  if (!next) return;
  event.preventDefault();
  next.focus();
  next.select();
}
