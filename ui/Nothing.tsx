import { LABELS } from './labels.ts';
import css from './Nothing.module.css';

/** In place of a feed with nothing to show: that there is none yet, or that it didn't load, with a way to try again. */
export function Nothing(props: {
  readonly title: string;
  readonly hint: string;
  /** Null when it did load. */
  readonly onTryAgain: (() => void) | null;
}) {
  return (
    <div className={css['nothing']} role={props.onTryAgain ? 'alert' : undefined}>
      <p className={css['why']}>{props.title}</p>
      <p>{props.hint}</p>
      {props.onTryAgain && (
        <button type="button" className={css['again']} onClick={props.onTryAgain}>
          {LABELS.tryAgain}
        </button>
      )}
    </div>
  );
}
