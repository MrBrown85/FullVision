import { Icon } from './Icon.tsx';
import css from './FilterChips.module.css';

interface Chip {
  readonly key: string;
  readonly text: string;
  /** What a press does, to the pointer and to a screen reader. */
  readonly tip: string;
  readonly label: string;
}

/** A chip for each filter that is on, in the room a toolbar has left. A press takes that filter off. */
export function FilterChips<C extends Chip>(props: {
  readonly chips: readonly C[];
  readonly onRemove: (chip: C) => void;
}) {
  if (!props.chips.length) return null;
  return (
    <div className={css['chips']}>
      {props.chips.map(chip => (
        <button
          key={chip.key}
          type="button"
          className={css['chip']}
          title={chip.tip}
          aria-label={chip.label}
          onClick={() => props.onRemove(chip)}
        >
          {chip.text}
          <Icon name="close" />
        </button>
      ))}
    </div>
  );
}
