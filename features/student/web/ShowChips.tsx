import { LABELS } from '../model/labels.ts';
import css from './ShowChips.module.css';

/** Chips that narrow a list to one kind, each with how many there are when that is given. */
export const ShowChips = <Id extends string>(props: {
  readonly chips: readonly { readonly id: Id; readonly name: string; readonly count?: number }[];
  readonly chosen: Id;
  readonly onChoose: (id: Id) => void;
  readonly label?: string;
}) => (
  <div className={css['chips']} role="group" aria-label={props.label ?? LABELS.show}>
    {props.chips.map(({ id, name, count }) => (
      <button
        key={id}
        type="button"
        className={css['chip']}
        aria-pressed={id === props.chosen}
        onClick={() => props.onChoose(id)}
      >
        {name}
        {count !== undefined && <span className={css['count']}> {count}</span>}
      </button>
    ))}
  </div>
);
