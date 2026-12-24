import { useBlocker, useNavigate, useSearch } from '@tanstack/react-router';
import { useEffect, useEffectEvent, useRef } from 'react';
import { fieldsOf, textOf } from '../data-api/check.ts';
import { readEveryClass } from '../data-api/classDetails.ts';
import type { ClassId, StudentId } from '../data-api/ids.ts';
import { isLocked, openClass, openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import type { TabId } from '../features/class-settings/model/tabs.ts';
import { tabOf } from '../features/class-settings/model/tabs.ts';
import { ClassSettings } from '../features/class-settings/web/ClassSettings.tsx';
import { Breadcrumb } from '../ui/Breadcrumb.tsx';
import css from './ClassSettingsPage.module.css';
import { NoClasses } from './NoClasses.tsx';
import { CLASS_SETTINGS_PAGE, STUDENT_PAGE, todayAt } from './pages.ts';
import { Shell } from './Shell.tsx';
import { useTitle } from './useTitle.ts';

const placeOf = (search: unknown): string => {
  const { class: of, manage } = fieldsOf(search);
  return `${textOf(of)}|${textOf(manage)}`;
};

type MayLeave = (() => Promise<boolean>) | null;

/** Another class, tab or page waits for the tab to say yes, when it has something to lose. */
function useGuard(): (mayLeave: MayLeave) => void {
  const mayLeave = useRef<MayLeave>(null);
  useBlocker({
    // Help opening beside the page is a move too, to the same place.
    shouldBlockFn: async ({ current, next }) =>
      (next.pathname !== current.pathname || placeOf(next.search) !== placeOf(current.search)) &&
      mayLeave.current !== null &&
      !(await mayLeave.current()),
    enableBeforeUnload: () => mayLeave.current !== null,
  });
  return guard => {
    mayLeave.current = guard;
  };
}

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
  const onGuard = useGuard();
  const openGradebook = async (classId: ClassId) => {
    if (await openClass(classId)) await navigate({ to: '/gradebook' });
  };
  const openStudent = async (classId: ClassId, id: StudentId) => {
    if (await openClass(classId)) await navigate({ to: STUDENT_PAGE, search: { id, course: classId } });
  };
  return (
    <Shell isWaiting={isWaiting}>
      {of ? (
        <div className={css['page']}>
          <div className={css['path']}>
            <Breadcrumb dashboard="/dashboard" here="Class Settings" />
          </div>
          <ClassSettings
            of={of}
            tab={tab}
            onGo={go}
            onOpenGradebook={classId => void openGradebook(classId).catch(reportError)}
            onOpenStudent={(classId, id) => void openStudent(classId, id).catch(reportError)}
            onGuard={onGuard}
            onGone={() => open && go(open, 'details')}
            todayAt={todayAt}
          />
        </div>
      ) : (
        <NoClasses />
      )}
    </Shell>
  );
}
