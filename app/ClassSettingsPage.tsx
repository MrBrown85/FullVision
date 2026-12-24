import { useBlocker, useNavigate, useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useEffect, useEffectEvent, useRef } from 'react';
import { fieldsOf, textOf } from '../data-api/check.ts';
import { readEveryClass } from '../data-api/classDetails.ts';
import type { ClassId, StudentId } from '../data-api/ids.ts';
import { isLocked, openClass, openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import type { TabId } from '../features/class-settings/model/tabs.ts';
import { tabOf } from '../features/class-settings/model/tabs.ts';
import { ClassSettings, NewClassPage } from '../features/class-settings/web/ClassSettings.tsx';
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

const Frame = ({ here, children }: { readonly here: string; readonly children: ReactNode }) => (
  <div className={css['page']}>
    <div className={css['path']}>
      <Breadcrumb dashboard="/dashboard" here={here} />
    </div>
    {children}
  </div>
);

/** What opens a class for good: looking at one here doesn't. */
function useOpening(go: (classId: ClassId, tab: TabId) => void) {
  const navigate = useNavigate();
  const openGradebook = async (classId: ClassId) => {
    if (await openClass(classId)) await navigate({ to: '/gradebook' });
  };
  const openStudent = async (classId: ClassId, id: StudentId) => {
    if (await openClass(classId)) await navigate({ to: STUDENT_PAGE, search: { id, course: classId } });
  };
  const settle = async (classId: ClassId) => {
    // A new class is the open one, and starts where its students are added.
    if (await openClass(classId)) go(classId, 'students');
  };
  return { openGradebook, openStudent, settle };
}

/** The class and tab the address names. */
function usePlace() {
  const asked: { readonly manage?: unknown; readonly class?: unknown } = useSearch({ strict: false });
  const classes = useDoor(readEveryClass);
  const open = useDoor(openClassId);
  const navigate = useNavigate();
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
  return { isNew: asked.manage === 'new', of, open, tab, go };
}

/** Class Settings under the top bar, with the classes where the student list would be. The address says which class and
    tab, so a reload or Back returns to them. */
export function ClassSettingsPage() {
  useTitle('FullVision — Class Settings');
  const isWaiting = useDoor(isLocked);
  const { isNew, of, open, tab, go } = usePlace();
  const navigate = useNavigate();
  const onGuard = useGuard();
  const startNew = () => void navigate({ to: CLASS_SETTINGS_PAGE, search: { manage: 'new' } }).catch(reportError);
  const leave = () => void navigate({ to: '/dashboard' }).catch(reportError);
  const { openGradebook, openStudent, settle } = useOpening(go);
  if (isNew)
    return (
      <Shell isWaiting={isWaiting}>
        <Frame here="New Class">
          <NewClassPage
            onChoose={classId => go(classId, 'details')}
            onMade={classId => void settle(classId).catch(reportError)}
            onCancel={() => (open ? go(open, 'details') : leave())}
          />
        </Frame>
      </Shell>
    );
  return (
    <Shell isWaiting={isWaiting}>
      {of ? (
        <Frame here="Class Settings">
          <ClassSettings
            of={of}
            tab={tab}
            onGo={go}
            onOpenGradebook={classId => void openGradebook(classId).catch(reportError)}
            onOpenStudent={(classId, id) => void openStudent(classId, id).catch(reportError)}
            onGuard={onGuard}
            onGone={() => open && go(open, 'details')}
            onNew={startNew}
            todayAt={todayAt}
          />
        </Frame>
      ) : (
        <NoClasses />
      )}
    </Shell>
  );
}
