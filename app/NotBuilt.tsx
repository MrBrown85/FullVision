import { openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import css from './NotBuilt.module.css';
import { todayAt } from './pages.ts';
import { useTitle } from './useTitle.ts';

/** Where a page will be. Until then it opens in today's FullVision, at the same class. */
export function NotBuilt({ path, name }: { readonly path: string; readonly name: string }) {
  const classId = useDoor(openClassId);
  useTitle(`FullVision — ${name}`);
  return <NotYet title={name} what="page" href={todayAt(path, classId ? { course: classId } : {})} />;
}

/** In place of what isn't built: the way to it in today's FullVision. */
export function NotYet({ title, what, href }: { title?: string; what: 'page' | 'tab'; href: string }) {
  return (
    <section className={css['box']}>
      {title && <h1 className={css['title']}>{title}</h1>}
      <p className={css['text']}>This {what} isn’t in the new FullVision yet.</p>
      <a className={css['link']} href={href}>
        Open It in Today’s FullVision
      </a>
    </section>
  );
}
