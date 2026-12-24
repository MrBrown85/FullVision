import type { KeyboardEvent, ReactNode } from 'react';
import css from './PickRows.module.css';

interface Row<Id extends string> {
  readonly id: Id;
  readonly name: ReactNode;
  readonly figure: { readonly words: string; readonly isChip: boolean };
}

/** Everyone, or every question, down the left. The up and down arrows move through them. */
export function PickRows<Id extends string>(props: {
  readonly label: string;
  readonly rows: readonly Row<Id>[];
  readonly open: Id | undefined;
  readonly onOpen: (id: Id) => void;
  /** Over them. */
  readonly children?: ReactNode;
}) {
  const { rows, open, onOpen } = props;
  const move = (event: KeyboardEvent<HTMLButtonElement>, at: number) => {
    const by = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    const to = by ? rows[at + by] : undefined;
    if (!to) return;
    event.preventDefault();
    event.currentTarget.closest('ul')?.querySelectorAll('button')[at + by]?.focus();
    onOpen(to.id);
  };
  return (
    <div className={css['side']}>
      {props.children}
      <ul className={css['list']} aria-label={props.label}>
        {rows.map(({ id, name, figure }, at) => (
          <li key={id}>
            <button
              type="button"
              className={css['row']}
              aria-current={id === open || undefined}
              onClick={() => onOpen(id)}
              onKeyDown={event => move(event, at)}
            >
              <span className={css['name']}>{name}</span>
              <span className={css[figure.isChip ? 'chip' : 'figure']}>{figure.words}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
