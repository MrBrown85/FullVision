import type { ComponentProps } from 'react';
import { Icon } from '../../../ui/Icon.tsx';
import css from './Tick.module.css';

/** A tick box as wide as its space, with an icon and its name. */
export function Tick(props: {
  readonly icon: ComponentProps<typeof Icon>['name'];
  readonly name: string;
  /** For a screen reader, when the name alone doesn't say what it is about. */
  readonly label?: string;
  readonly isOn: boolean;
  /** It stays as it is for now. */
  readonly isHeld?: boolean;
  readonly 'aria-describedby'?: string;
  /** The pointer or the keyboard is on it, or has left. */
  readonly onRest?: (isOn: boolean) => void;
  readonly onPress: () => void;
}) {
  const { isOn, isHeld, onRest } = props;
  return (
    <button
      type="button"
      role="checkbox"
      className={css['tick']}
      aria-checked={isOn}
      aria-label={props.label}
      aria-disabled={isHeld || undefined}
      aria-describedby={props['aria-describedby']}
      onPointerEnter={() => onRest?.(true)}
      onPointerLeave={() => onRest?.(false)}
      onFocus={() => onRest?.(true)}
      onBlur={() => onRest?.(false)}
      onClick={() => !isHeld && props.onPress()}
    >
      <Icon name={props.icon} />
      <span className={css['name']}>{props.name}</span>
      <span className={css['box']}>{isOn && <Icon name="check" />}</span>
    </button>
  );
}
