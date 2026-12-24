import type { ReactNode } from 'react';
import css from './Failed.module.css';

/** In place of what didn't open: what to do about it, and Try Again. */
export function Failed({
  title,
  children,
  onTryAgain = () => location.reload(),
}: {
  readonly title: string;
  readonly children: ReactNode;
  readonly onTryAgain?: () => void;
}) {
  return (
    <section className={css['failed']} role="alert">
      <h1 className={css['title']}>{title}</h1>
      <p>{children}</p>
      <button type="button" className={css['again']} onClick={onTryAgain}>
        Try Again
      </button>
    </section>
  );
}
