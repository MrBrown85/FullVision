import type { ReactNode } from 'react';
import css from './Section.module.css';

/** A heading with its count, something to press beside it, and what it is about. */
export function Section(props: {
  readonly title: string;
  readonly count?: number | string;
  /** Beside the title: what it is shown by. */
  readonly by?: ReactNode;
  readonly aside?: ReactNode;
  readonly children?: ReactNode;
}) {
  const { title, count, by, aside, children } = props;
  return (
    <section className={css['section']}>
      <div className={css['head']}>
        <h3 className={css['title']}>
          {title}
          {by}
          {count !== undefined && <span className={css['count']}>· {count}</span>}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Lists side by side, or one under another in a small window. */
export const Columns = ({ count, children }: { readonly count: number; readonly children: ReactNode }) => (
  <div className={css['columns']} data-count={count}>
    {children}
  </div>
);

export const Column = ({ children }: { readonly children: ReactNode }) => (
  <div className={css['column']}>{children}</div>
);

/** Parted from what is above it by a thin line. */
export const Ruled = ({ children }: { readonly children: ReactNode }) => <div className={css['ruled']}>{children}</div>;

/** A small button that reads as a link: "Show All 12". */
export function TextButton(props: {
  readonly children: string;
  /** What it shows is on the screen. */
  readonly isOpen?: boolean;
  readonly onPress: () => void;
}) {
  return (
    <button type="button" className={css['link']} aria-expanded={props.isOpen} onClick={props.onPress}>
      {props.children}
    </button>
  );
}

export const TextLink = ({ href, children }: { readonly href: string; readonly children: string }) => (
  <a className={css['link']} href={href}>
    {children}
  </a>
);

/** How much of a whole, in grey: it is not a level. */
export const Track = ({ fill }: { readonly fill: number }) => (
  <span className={css['track']}>
    <span style={{ width: `${Math.round(fill)}%` }} />
  </span>
);
