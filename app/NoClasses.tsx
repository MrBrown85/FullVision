import css from './NotBuilt.module.css';
import { todayAt } from './pages.ts';

/** Every page, for a teacher with no classes. TEMPORARY until 2027-06-30: Create Class takes the link's place. */
export function NoClasses() {
  return (
    <section className={css['box']}>
      <h1 className={css['title']}>No Classes Yet</h1>
      <p className={css['text']}>Make your first class in today’s FullVision, then reload this page.</p>
      <a className={css['link']} href={todayAt('/dashboard')}>
        Open Today’s FullVision
      </a>
    </section>
  );
}
