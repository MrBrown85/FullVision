import type { ReactNode, Ref } from 'react';
import css from './Page.module.css';

/** A page of one column. Its title is said to a screen reader only: the page switcher names the page on screen. */
export function Page(props: {
  readonly title: string;
  /** The column, for a page that moves the keyboard within it. */
  readonly ref?: Ref<HTMLDivElement>;
  /** Marks the column while a choice is tried, so what it would hide can fade (`[data-preview]`). */
  readonly isFading?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <div className={css['page']}>
      <div ref={props.ref} className={css['column']} data-preview={props.isFading || undefined}>
        <h1 className={css['title']}>{props.title}</h1>
        {props.children}
      </div>
    </div>
  );
}
