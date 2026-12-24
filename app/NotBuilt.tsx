import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import css from './NotBuilt.module.css';
import { CLASS_SETTINGS_PAGE, todayAt } from './pages.ts';
import { useTitle } from './useTitle.ts';

/** In place of a page or a tab: what is so, and the way on. */
export function Notice(props: {
  readonly title?: string;
  readonly text: string;
  readonly way: string;
  readonly href: string;
  readonly children?: ReactNode;
}) {
  return (
    <section className={css['box']}>
      {props.title && <h1 className={css['title']}>{props.title}</h1>}
      <p className={css['text']}>{props.text}</p>
      <a className={css['link']} href={props.href}>
        {props.way}
      </a>
      {props.children}
    </section>
  );
}

const OPEN_TODAY = 'Open It in Today’s FullVision';

/** Where a page will be. Until then it opens in today's FullVision, at the same class. */
export function NotBuilt(props: {
  readonly path: string;
  readonly name: string;
  /** What else its address asks for there, as `{ tab: 'progress' }`. */
  readonly asks?: Readonly<Record<string, string>>;
}) {
  const { path, name, asks } = props;
  const classId = useDoor(openClassId);
  useTitle(`FullVision — ${name}`);
  const href = todayAt(path, { ...(classId && { course: classId }), ...asks });
  return (
    <Notice title={name} text="This page isn’t in the new FullVision yet." way={OPEN_TODAY} href={href}>
      {/* The Dashboard's own button, until it is built. */}
      {path === '/dashboard' && (
        <Link className={css['link']} to={CLASS_SETTINGS_PAGE}>
          Class Settings
        </Link>
      )}
    </Notice>
  );
}
