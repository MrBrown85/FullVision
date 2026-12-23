import { Dot } from '../../../ui/Options.tsx';
import type { MouseEvent, ReactNode } from 'react';
import css from './Chips.module.css';
import { LABELS } from '../model/labels.ts';

type OnPress = (event: MouseEvent<HTMLButtonElement>) => void;

/** "+ Add Tag": opens a list. */
export function AddChip(props: {
  readonly name: string;
  /** What is chosen from it, in place of its name. */
  readonly chosen?: string | undefined;
  readonly label?: string;
  readonly hasArrow?: boolean;
  readonly isOpen: boolean;
  readonly onPress: OnPress;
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

/** Something picked, with a × to take it off. */
export function PickedChip(props: {
  readonly kind: 'student' | 'tag' | 'link';
  readonly name: string;
  readonly dot?: string;
  readonly picture?: ReactNode;
  readonly isOpen?: boolean;
  /** Opens its list again, to change it. */
  readonly onPress?: OnPress;
  /** Without it, it stays. */
  readonly onRemove?: () => void;
}) {
  const { kind, name, dot, picture, onPress, onRemove } = props;
  return (
    <span className={css['picked']} data-kind={kind}>
      {dot && <Dot colour={dot} />}
      {picture}
      {onPress ? (
        <button type="button" className={css['name']} aria-expanded={props.isOpen} onClick={onPress}>
          {name}
        </button>
      ) : (
        <span className={css['name']}>{name}</span>
      )}
      {onRemove && (
        <button type="button" className={css['remove']} aria-label={`${LABELS.remove} ${name}`} onClick={onRemove}>
          ×
        </button>
      )}
    </span>
  );
}

export const Parting = () => <span className={css['parting']} aria-hidden="true" />;

export const RowName = ({ children }: { readonly children: string }) => (
  <span className={css['rowName']}>{children}</span>
);
