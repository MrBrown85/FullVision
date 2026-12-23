import type { ReactNode } from 'react';
import css from './DaySection.module.css';

/** The cards of one day of a feed, under its name. */
export function DaySection(props: {
  readonly name: string;
  readonly icon?: ReactNode;
  /** "12 observations", at the other end of the line. */
  readonly count?: string;
  readonly children: ReactNode;
}) {
  return (
    <section className={css['day']}>
      <header className={css['heading']}>
        <h2 className={css['name']}>
          {props.icon}
          {props.name}
        </h2>
        {props.count && <span className={css['count']}>{props.count}</span>}
      </header>
      {props.children}
    </section>
  );
}
