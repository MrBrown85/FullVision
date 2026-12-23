import type { ObservationType } from '../../../data-api/observations.ts';
import { TYPES } from '../model/kinds.ts';
import { LABELS } from '../model/labels.ts';
import css from './TypeChips.module.css';

/** Strength, Growth, Concern and Note. A press on the chosen one takes it off. */
export function TypeChips(props: {
  readonly chosen: ObservationType | null;
  readonly onChoose: (type: ObservationType | null) => void;
}) {
  return (
    <span role="group" aria-label={LABELS.type} className={css['types']}>
      {TYPES.map(({ id, name }) => (
        <button
          key={id}
          type="button"
          className={css['type']}
          data-type={id}
          aria-pressed={id === props.chosen}
          onClick={() => props.onChoose(id === props.chosen ? null : id)}
        >
          {name}
        </button>
      ))}
    </span>
  );
}
