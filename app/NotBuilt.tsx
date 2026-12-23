import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import css from './NotBuilt.module.css';
import { CLASS_SETTINGS_PAGE, todayAt } from './pages.ts';
import { useTitle } from './useTitle.ts';

/** Where a page will be. Until then it opens in today's FullVision, at the same class. */
export function NotBuilt({ path, name }: { readonly path: string; readonly name: string }) {
  const classId = useDoor(openClassId);
  useTitle(`FullVision — ${name}`);
  return (
    <NotYet title={name} what="page" href={todayAt(path, classId ? { course: classId } : {})}>
      {/* The Dashboard's own button, until it is built. */}
      {path === '/dashboard' && (
        <Link className={css['link']} to={CLASS_SETTINGS_PAGE}>
          Class Settings
        </Link>
      )}
    </NotYet>
  );
}

/** In place of what isn't built: the way to it in today's FullVision. */
export function NotYet(props: { title?: string; what: 'page' | 'tab'; href: string; children?: ReactNode }) {
  const { title, what, href } = props;
  return (
    <section className={css['box']}>
      {title && <h1 className={css['title']}>{title}</h1>}
      <p className={css['text']}>This {what} isn’t in the new FullVision yet.</p>
      <a className={css['link']} href={href}>
        Open It in Today’s FullVision
      </a>
      {props.children}
    </section>
  );
}
