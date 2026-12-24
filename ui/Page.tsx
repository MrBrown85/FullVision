import type { ReactNode, Ref } from 'react';
import css from './Page.module.css';

/** A page of one column. Its title is said to a screen reader only: the page switcher names the page on screen. */
export function Page(props: {
  readonly title: string;
  /** The column, for a page that moves the keyboard within it. */
  readonly ref?: Ref<HTMLDivElement>;
  /** The pointer rests on a filter: what it would hide fades. */
  readonly isPreviewing?: boolean;
  /** What stays at its top while the rest scrolls. */
  readonly top?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <div className={css['page']}>
      <div ref={props.ref} className={css['column']} data-preview={props.isPreviewing || undefined}>
        <h1 className={css['title']}>{props.title}</h1>
        {props.top && <div className={css['top']}>{props.top}</div>}
        {props.children}
      </div>
    </div>
  );
}
