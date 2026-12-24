import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import css from './Paper.module.css';

/** What the printer gets, page by page. */
export const Paper = ({ children }: { readonly children: ReactNode }) =>
  createPortal(<div className={css['paper']}>{children}</div>, document.body);
