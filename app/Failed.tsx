import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import css from './Failed.module.css';

/** In place of what didn't open: what to do about it, and Try Again. */
export function Failed(props: {
  readonly title: string;
  /** Trying again wouldn't open it: the way on is the Gradebook. */
  readonly isLasting?: boolean;
  readonly children: ReactNode;
  /** Without it, the page is loaded again. */
  readonly onTryAgain?: () => void;
}) {
  return (
    <section className={css['failed']} role="alert">
      <h1 className={css['title']}>{props.title}</h1>
      <p>{props.children}</p>
      {props.isLasting ? (
        <Link to="/gradebook" className={css['way']}>
          Open Gradebook
        </Link>
      ) : (
        <button type="button" className={css['way']} onClick={props.onTryAgain ?? (() => location.reload())}>
          Try Again
        </button>
      )}
    </section>
  );
}
