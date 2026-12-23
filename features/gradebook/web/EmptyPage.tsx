import type { ReactNode } from 'react';
import css from './EmptyPage.module.css';

/** In place of the grid when there is nothing to put in it: why, and the one step that changes it. */
export const EmptyPage = ({ text, children }: { readonly text: string; readonly children?: ReactNode }) => (
  <div className={css['card']}>
    <p className={css['text']}>{text}</p>
    {children}
  </div>
);
