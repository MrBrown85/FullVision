import { openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import css from './NotBuilt.module.css';
import { todayAt } from './pages.ts';
import { useTitle } from './useTitle.ts';

/** Where a page will be. Until then it opens in today's FullVision, at the same class. */
export function NotBuilt({ path, name }: { readonly path: string; readonly name: string }) {
  const classId = useDoor(openClassId);
  useTitle(`FullVision — ${name}`);
  return (
    <section className={css['box']}>
      <h1 className={css['title']}>{name}</h1>
      <p className={css['text']}>This page isn’t in the new FullVision yet.</p>
      <a className={css['link']} href={todayAt(path, classId ? { course: classId } : {})}>
        Open It in Today’s FullVision
      </a>
    </section>
  );
}
