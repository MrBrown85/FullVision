import type { MouseEvent } from 'react';
import css from './AddChip.module.css';

/** "+ Add Tag": opens a list, or a box. */
export function AddChip(props: {
  readonly name: string;
  /** What is chosen from it, in place of its name. */
  readonly chosen?: string | undefined;
  readonly label?: string;
  readonly hasArrow?: boolean;
  readonly opens?: 'listbox' | 'dialog';
  readonly isOpen: boolean;
  readonly onPress: (event: MouseEvent<HTMLButtonElement>) => void;
  /** The words beside it. */
  readonly 'aria-describedby'?: string;
}) {
  return (
    <button
      type="button"
      className={css['add']}
      data-chosen={props.chosen !== undefined || undefined}
      aria-label={props.label}
      aria-describedby={props['aria-describedby']}
      aria-haspopup={props.opens ?? 'listbox'}
      aria-expanded={props.isOpen}
      onClick={props.onPress}
    >
      {props.chosen ?? `+ ${props.name}`}
      {props.hasArrow && (
        <span className={css['arrow']} aria-hidden="true">
          ▾
        </span>
      )}
    </button>
  );
}
