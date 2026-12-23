import { Link } from '@tanstack/react-router';
import { openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import css from './NotBuilt.module.css';
import { CLASS_SETTINGS_PAGE, todayAt } from './pages.ts';
import { useTitle } from './useTitle.ts';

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
  return (
    <section className={css['box']}>
      <h1 className={css['title']}>{name}</h1>
      <p className={css['text']}>This page isn’t in the new FullVision yet.</p>
      <a className={css['link']} href={todayAt(path, { ...(classId && { course: classId }), ...asks })}>
        Open It in Today’s FullVision
      </a>
      {/* The Dashboard's own button, until it is built. */}
      {path === '/dashboard' && (
        <Link className={css['link']} to={CLASS_SETTINGS_PAGE}>
          Class Settings
        </Link>
      )}
    </section>
  );
}
