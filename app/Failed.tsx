import type { ReactNode } from 'react';
import css from './Failed.module.css';

/** In place of what didn't open: what to do about it, and Try Again. */
export function Failed({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <section className={css['failed']} role="alert">
      <h1 className={css['title']}>{title}</h1>
      <p>{children}</p>
      <button type="button" className={css['again']} onClick={() => location.reload()}>
        Try Again
      </button>
    </section>
  );
}
