import type { ReactNode } from 'react';
import css from './EmptyPage.module.css';

interface Props {
  readonly text: string;
  /** For what went wrong, which a screen reader says at once: how many times it has. Each new number is said again. */
  readonly failures?: number | undefined;
  readonly children?: ReactNode;
}

/** In place of the grid when there is nothing to put in it: why, and the one step that changes it. */
export const EmptyPage = ({ text, failures, children }: Props) => (
  <div className={css['card']}>
    <p key={failures} role={failures ? 'alert' : undefined} className={css['text']}>
      {text}
    </p>
    {children}
  </div>
);
