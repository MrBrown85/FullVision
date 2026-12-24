import type { ReactNode } from 'react';
import css from './RubricCard.module.css';

/** A rubric, or a way to start one: its name and buttons, what is in it, and a line under it. */
export function RubricCard(props: {
  readonly label: string;
  readonly name: ReactNode;
  readonly meta?: ReactNode;
  readonly buttons: ReactNode;
  readonly foot?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <section className={css['card']} aria-label={props.label}>
      <header className={css['head']}>
        <span className={css['name']}>{props.name}</span>
        <span className={css['meta']}>{props.meta}</span>
        <span className={css['buttons']}>{props.buttons}</span>
      </header>
      {props.children}
      {props.foot && <footer className={css['foot']}>{props.foot}</footer>}
    </section>
  );
}
