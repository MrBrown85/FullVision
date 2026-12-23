import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { useEffect, useEffectEvent } from 'react';
import { readEveryClass } from '../data-api/classDetails.ts';
import type { ClassId } from '../data-api/ids.ts';
import { isLocked, openClass, openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import type { TabId } from '../features/class-settings/model/tabs.ts';
import { tabOf } from '../features/class-settings/model/tabs.ts';
import { ClassSettings } from '../features/class-settings/web/ClassSettings.tsx';
import css from './ClassSettingsPage.module.css';
import { NoClasses } from './NoClasses.tsx';
import { CLASS_SETTINGS_PAGE, todayAt } from './pages.ts';
import { Shell } from './Shell.tsx';
import { useTitle } from './useTitle.ts';

/** Class Settings under the top bar, with the classes where the student list would be. The address says which class and
    tab, so a reload or Back returns to them. */
export function ClassSettingsPage() {
  const asked: { readonly manage?: unknown; readonly class?: unknown } = useSearch({ strict: false });
  const classes = useDoor(readEveryClass);
  const open = useDoor(openClassId);
  const isWaiting = useDoor(isLocked);
  const navigate = useNavigate();
  useTitle('FullVision — Class Settings');
  const named = classes.find(({ id, firstId }) => id === asked.class || firstId === asked.class);
  const of = named ?? classes.find(({ id }) => id === open);
  const tab = tabOf(asked.manage);
  const go = (classId: ClassId, manage: TabId) =>
    void navigate({ to: CLASS_SETTINGS_PAGE, search: { manage, class: classId }, replace: true }).catch(reportError);
  // The server has named the class in the address.
  const newId = named && named.id !== asked.class ? named.id : null;
  const follow = useEffectEvent((classId: ClassId) => go(classId, tab));
  useEffect(() => {
    if (newId) follow(newId);
  }, [newId]);
  const openGradebook = async (classId: ClassId) => {
    if (await openClass(classId)) await navigate({ to: '/gradebook' });
  };
  return (
    <Shell isWaiting={isWaiting}>
      {of ? (
        <div className={css['page']}>
          <nav className={css['path']} aria-label="Breadcrumb">
            <Link to="/dashboard">Dashboard</Link>
            <span aria-hidden="true">›</span>
            <span aria-current="page">Class Settings</span>
          </nav>
          <ClassSettings
            of={of}
            tab={tab}
            onGo={go}
            onOpenGradebook={classId => void openGradebook(classId).catch(reportError)}
            todayAt={todayAt}
          />
        </div>
      ) : (
        <NoClasses />
      )}
    </Shell>
  );
}
