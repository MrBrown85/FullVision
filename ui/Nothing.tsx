import type { ReactNode } from 'react';
import { LABELS } from './labels.ts';
import css from './Nothing.module.css';

/** In place of a feed with nothing to show: that there is none yet, or that it didn't load, with a way to try again. A
 * screen reader hears the words when they change. Draw it with no title while there is a feed: only a change in a part
 * already on the page is sure to be heard. */
export function Nothing(props: {
  readonly title?: string;
  /** '' for none. */
  readonly hint?: string;
  /** Null when it did load. */
  readonly onTryAgain: (() => void) | null;
  /** What to do about there being none, under the words. */
  readonly children?: ReactNode;
}) {
  return (
    <div className={props.title && css['nothing']}>
      <div className={css['words']} role={props.onTryAgain ? 'alert' : 'status'}>
        {props.title && <h2 className={css['why']}>{props.title}</h2>}
        {props.hint && <p>{props.hint}</p>}
      </div>
      {props.onTryAgain && (
        <button type="button" className={css['again']} onClick={props.onTryAgain}>
          {LABELS.tryAgain}
        </button>
      )}
      {props.children}
    </div>
  );
}
