import type { ReactNode } from 'react';
import css from './Chip.module.css';

/** A word or a count beside something. `own`: the teacher's, or in the comment. */
export const Chip = (props: {
  readonly look?: 'plain' | 'own' | 'up' | 'warn';
  readonly title?: string;
  readonly children: ReactNode;
}) => (
  <span className={css['chip']} data-look={props.look ?? 'plain'} title={props.title}>
    {props.children}
  </span>
);
