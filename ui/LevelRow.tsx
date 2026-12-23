import css from './LevelRow.module.css';
import { LABELS } from './labels.ts';

/** The levels side by side, to read and not to press. A saved one is filled. One only suggested has a dashed edge, and
    says so to a screen reader and on hover, so it is never taken for a grade. */
export function LevelRow(props: {
  /** "Interpreting Data for Ava Lee". */
  readonly label: string;
  /** `level` is its colour, 1 to 4. */
  readonly levels: readonly { readonly level: number; readonly name: string }[];
  /** The one it is on. None, when no level is. */
  readonly on: number;
  readonly isSaved: boolean;
}) {
  const says = props.isSaved ? LABELS.saved : LABELS.suggested;
  return (
    <ul className={css['row']} aria-label={props.label}>
      {props.levels.map(({ level, name }) =>
        level === props.on ? (
          <li key={level} data-level={level} data-on={props.isSaved ? 'saved' : 'suggested'} title={says}>
            {name}
            <span className={css['said']}>, {says}</span>
          </li>
        ) : (
          <li key={level}>{name}</li>
        ),
      )}
    </ul>
  );
}
