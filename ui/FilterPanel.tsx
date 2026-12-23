import type { KeyboardEvent, ReactNode } from 'react';
import { useLayoutEffect, useRef } from 'react';
import css from './FilterPanel.module.css';

/** What a page can be filtered by: a list for each kind, side by side, over Clear Filters. It opens under what holds it
    and stays open while boxes are ticked. */
export function FilterPanel(props: {
  readonly label: string;
  readonly clearLabel: string;
  /** A filter is on. */
  readonly canClear: boolean;
  readonly onClear: () => void;
  /** Its lists (`TickList`). */
  readonly children: ReactNode;
}) {
  const panel = useInWindow();
  return (
    <div ref={panel} className={css['panel']} role="group" aria-label={props.label}>
      <div className={css['lists']}>{props.children}</div>
      <div className={css['foot']}>
        <button
          type="button"
          className={css['clear']}
          disabled={!props.canClear}
          onClick={() => {
            props.onClear();
            panel.current?.querySelector<HTMLElement>(ROWS)?.focus();
          }}
        >
          {props.clearLabel}
        </button>
      </div>
    </div>
  );
}

const ROWS = '[role=checkbox], [role=radio]';

/** ↑ and ↓ move through a list's rows, round from the last to the first. From a search box over them, ↓ goes to the
    first and ↑ to the last. */
function moveInList(event: KeyboardEvent<HTMLElement>): void {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  const rows = [...event.currentTarget.querySelectorAll<HTMLElement>(ROWS)];
  const at = rows.findIndex(row => row === event.target);
  const isSearch = event.target instanceof HTMLInputElement && event.target.type === 'text';
  if (at < 0 && !isSearch) return;
  event.preventDefault();
  const to = event.key === 'ArrowDown' ? at + 1 : Math.max(at, 0) - 1;
  rows[(to + rows.length) % rows.length]?.focus({ focusVisible: true });
}

/** One kind of filter: its heading over its rows (`Tick`), which scroll when there are many. */
export function TickList(props: {
  /** What a screen reader calls the list. */
  readonly name: string;
  /** Over the rows, when it is not the name. */
  readonly heading?: string;
  /** Between the heading and the rows: a search box. */
  readonly top?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- arrow keys, from the rows inside it
    <div
      className={css['list']}
      role="group"
      aria-label={props.name}
      data-top={props.top ? true : undefined}
      onKeyDown={moveInList}
    >
      <ListHeading>{props.heading ?? props.name}</ListHeading>
      {props.top}
      <div className={css['boxes']}>{props.children}</div>
    </div>
  );
}

/** A heading in a list, over the rows it is for. */
export const ListHeading = ({ children }: { readonly children: string }) => (
  <span className={css['heading']}>{children}</span>
);

/** A row to tick. `some`: a dash, for a folder with only some of its rows ticked. */
export function Tick(props: {
  readonly name: string;
  /** A colour beside the name. */
  readonly dot?: string | undefined;
  readonly tick: 'all' | 'some' | 'none';
  /** One of several that can be on, or the one that can: a round mark. */
  readonly kind?: 'many' | 'one';
  /** Set in under the row above it. */
  readonly isInside?: boolean;
  readonly onTick: () => void;
}) {
  const { name, dot, tick, kind = 'many' } = props;
  return (
    <button
      type="button"
      role={kind === 'one' ? 'radio' : 'checkbox'}
      aria-checked={tick === 'some' ? 'mixed' : tick === 'all'}
      className={css['box']}
      data-inside={props.isInside || undefined}
      onClick={props.onTick}
    >
      <span className={css['tick']} />
      {dot && <span className={css['dot']} style={{ background: dot }} />}
      <span className={css['name']}>{name}</span>
    </button>
  );
}

/** Slides the panel left when it would run off the window, and gives its lists only the room there is below. */
function useInWindow() {
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const place = () => {
      const element = panel.current;
      if (!element) return;
      element.style.left = '0';
      const { left, right, top } = element.getBoundingClientRect();
      element.style.left = `${-Math.max(0, Math.min(right - innerWidth + 8, left - 8))}px`;
      // 96 px is the lists' heading and the foot.
      element.style.setProperty('--room', `${Math.max(120, Math.min(374, innerHeight - top - 8 - 96))}px`);
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, []);
  return panel;
}
