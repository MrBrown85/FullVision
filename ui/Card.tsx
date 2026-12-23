import type { ReactNode } from 'react';
import { useId } from 'react';
import css from './Card.module.css';

/** One subject on a page, under its title. */
export function Card({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  const id = useId();
  return (
    <section className={css['card']} aria-labelledby={id}>
      <h2 id={id} className={css['title']}>
        {title}
      </h2>
      {children}
    </section>
  );
}
