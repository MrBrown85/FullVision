import { LABELS } from '../model/labels.ts';
import css from './Said.module.css';

/** A line about the work, with Try Again where that may help. */
export const Said = (props: { readonly words: string; readonly onAgain?: (() => void) | undefined }) => (
  <div className={css['said']}>
    <p role="status">{props.words}</p>
    {props.onAgain && (
      <button type="button" className={css['again']} onClick={props.onAgain}>
        {LABELS.tryAgain}
      </button>
    )}
  </div>
);
