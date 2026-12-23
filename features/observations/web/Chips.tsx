import type { MouseEvent } from 'react';
import css from './Chips.module.css';

/** "+ Add Tag": opens a list. */
export function AddChip(props: {
  readonly name: string;
  /** What is chosen from it, in place of its name. */
  readonly chosen?: string | undefined;
  readonly label?: string;
  readonly hasArrow?: boolean;
  readonly isOpen: boolean;
  readonly onPress: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      className={css['add']}
      data-chosen={props.chosen !== undefined || undefined}
      aria-label={props.label}
      aria-haspopup="listbox"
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

export const Parting = () => <span className={css['parting']} aria-hidden="true" />;

export const RowName = ({ children }: { readonly children: string }) => (
  <span className={css['rowName']}>{children}</span>
);
