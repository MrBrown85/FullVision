import type { ReactNode } from 'react';
import { useId } from 'react';
import css from './Card.module.css';

/** One subject on a page, under its title if it has one. */
export function Card(props: {
  readonly title?: string;
  /** At the end of the title's line. */
  readonly beside?: ReactNode;
  readonly children: ReactNode;
}) {
  const { title } = props;
  const id = useId();
  return (
    <section className={css['card']} aria-labelledby={title && id}>
      {title && (
        <header className={css['head']}>
          <h2 id={id} className={css['title']}>
            {title}
          </h2>
          {props.beside}
        </header>
      )}
      {props.children}
    </section>
  );
}
