import { Link } from '@tanstack/react-router';
import { isLocked, openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { LABELS } from '../features/observations/model/labels.ts';
import { MyStarters } from '../features/observations/web/MyStarters.tsx';
import { NoClasses } from './NoClasses.tsx';
import { Shell } from './Shell.tsx';
import css from './ClassSettingsPage.module.css';
import { useTitle } from './useTitle.ts';

/** My Sentence Starters under the top bar. They are the teacher's, not a class's, so there is no student list. */
export function StartersPage() {
  const classId = useDoor(openClassId);
  const isWaiting = useDoor(isLocked);
  useTitle(`FullVision — ${LABELS.myStarters}`);
  return (
    <Shell isWaiting={isWaiting}>
      {classId ? (
        <div className={css['page']}>
          <nav className={css['path']} aria-label="Breadcrumb">
            <Link to="/observations">Observations</Link>
            <span aria-hidden="true">›</span>
            <span aria-current="page">{LABELS.myStarters}</span>
          </nav>
          <MyStarters classId={classId} />
        </div>
      ) : (
        <NoClasses />
      )}
    </Shell>
  );
}
