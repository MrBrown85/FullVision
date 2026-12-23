import type { MouseEvent, ReactNode } from 'react';
import { LABELS } from './labels.ts';
import css from './PickedChip.module.css';

/** Something picked, with a × to take it off. */
export function PickedChip(props: {
  readonly kind: 'student' | 'tag' | 'link';
  readonly name: string;
  /** Before its name. */
  readonly picture?: ReactNode;
  readonly isOpen?: boolean;
  /** Opens its list again, to change it. */
  readonly onPress?: (event: MouseEvent<HTMLButtonElement>) => void;
  /** Without it, it stays. */
  readonly onRemove?: () => void;
}) {
  const { kind, name, picture, onPress, onRemove } = props;
  return (
    <span className={css['picked']} data-kind={kind}>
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
