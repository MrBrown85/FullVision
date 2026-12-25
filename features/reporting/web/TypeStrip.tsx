import type { CommentNoteFilter, TypeCount } from '../model/panels.ts';
import css from './TypeStrip.module.css';

/** How many of each type. On the box a press opens the panel on it, and in the panel it is the one shown. */
export function TypeStrip(props: {
  readonly label: string;
  readonly counts: readonly TypeCount[];
  readonly chosen?: CommentNoteFilter;
  readonly onChoose: (filter: CommentNoteFilter, opener: HTMLElement) => void;
}) {
  const { chosen } = props;
  return (
    <div className={css['strip']} role="group" aria-label={props.label}>
      {props.counts.map(({ id, name, tip, count }) => (
        <button
          key={id}
          type="button"
          className={css['type']}
          title={tip}
          aria-pressed={chosen === undefined ? undefined : chosen === id}
          onClick={event => props.onChoose(id, event.currentTarget)}
        >
          <strong>{count}</strong> {name}
        </button>
      ))}
    </div>
  );
}
