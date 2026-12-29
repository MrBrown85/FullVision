import { useBlocker, useNavigate, useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { fieldsOf, textOf } from '../data-api/check.ts';
import { readEveryClass } from '../data-api/classDetails.ts';
import type { ClassId, StudentId } from '../data-api/ids.ts';
import { isLocked, openClass, openClassId, readListState } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import type { TabId } from '../features/class-settings/model/tabs.ts';
import { tabOf } from '../features/class-settings/model/tabs.ts';
import { forgetTypedTerms, hasAnyTypedTerms } from '../features/class-settings/web/useTerms.ts';
import { ClassSettings, NewClassPage } from '../features/class-settings/web/ClassSettings.tsx';
import { Breadcrumb } from '../ui/Breadcrumb.tsx';
import { useQuestion } from '../ui/useQuestion.tsx';
import css from './ClassSettingsPage.module.css';
import { useLeftForm } from './leftForm.ts';
import { NoClasses } from './NoClasses.tsx';
import { CLASS_SETTINGS_PAGE, STUDENT_PAGE, todayAt } from './pages.ts';
import { Shell } from './Shell.tsx';
import { TYPED } from './useLeaving.ts';
import { useTitle } from './useTitle.ts';

const placeOf = (search: unknown): string => {
  const { course, manage } = fieldsOf(search);
  return `${textOf(course)}|${textOf(manage)}`;
};

type MayLeave = (() => Promise<boolean>) | null;

/** Another class, tab or page waits for the tab to say yes, when it has something to lose. Reporting Terms typed and not
    saved stay through the other tabs and classes, so only leaving the page asks about them. */
function useGuard() {
  const mayLeave = useRef<MayLeave>(null);
  const { box, ask } = useQuestion();
  const mayLoseTerms = async () => {
    if (!hasAnyTypedTerms()) return true;
    if (!(await ask({ title: 'Unsaved Changes', message: TYPED, yes: 'Leave Anyway', isDanger: true }))) return false;
    forgetTypedTerms();
    return true;
  };
  useBlocker({
    // Help opening beside the page is a move too, to the same place.
    shouldBlockFn: async ({ current, next }) =>
      ((next.pathname !== current.pathname || placeOf(next.search) !== placeOf(current.search)) &&
        mayLeave.current !== null &&
        !(await mayLeave.current())) ||
      (next.pathname !== current.pathname && !(await mayLoseTerms())),
    enableBeforeUnload: () => mayLeave.current !== null || hasAnyTypedTerms(),
  });
  const onGuard = (guard: MayLeave) => {
    mayLeave.current = guard;
  };
  return { box, onGuard };
}

const Frame = (props: { readonly here: string; readonly whose?: string | undefined; readonly children: ReactNode }) => (
  <div className={css['page']}>
    <div className={css['path']}>
      <Breadcrumb dashboard="/dashboard" here={props.here} from={useLeftForm()} whose={props.whose} />
    </div>
    {props.children}
  </div>
);

/** Until the class the address names has come. */
const Coming = () => (
  <Shell isWaiting>
    <Frame here="Class Settings">{null}</Frame>
  </Shell>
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
  const leave = () => void navigate({ to: '/dashboard' }).catch(reportError);
  return { openGradebook, openStudent, settle, leave };
}

/** The class and tab the address names. */
function usePlace() {
  const asked = useSearch({ from: CLASS_SETTINGS_PAGE });
  const classes = useDoor(readEveryClass);
  const open = useDoor(openClassId);
  const navigate = useNavigate();
  const named = classes.find(({ id, firstId }) => id === asked.course || firstId === asked.course);
  // One made on another device isn't in the list saved here: another in its place would be taken for it.
  const isComing = useDoor(readListState) === 'on its way' && Boolean(asked.course) && !named;
  const of = named ?? classes.find(({ id }) => id === open);
  const tab = tabOf(asked.manage);
  const go = (classId: ClassId, manage: TabId) =>
    void navigate({ to: CLASS_SETTINGS_PAGE, search: { manage, course: classId }, replace: true }).catch(reportError);
  // The server has named the class in the address.
  const newId = named && named.id !== asked.course ? named.id : null;
  const follow = useEffectEvent((classId: ClassId) => go(classId, tab));
  useEffect(() => {
    if (newId) follow(newId);
  }, [newId]);
  const goToOpen = () => {
    const now = openClassId();
    if (now) go(now, 'details');
  };
  const step = asked.step ? (2 as const) : (1 as const);
  const goToStep = (to: 1 | 2) =>
    void navigate({
      to: CLASS_SETTINGS_PAGE,
      search: { manage: 'new', ...(to === 2 && { step: '2' as const }) },
    }).catch(reportError);
  return { isNew: asked.manage === 'new', isComing, of, open, tab, go, goToOpen, step, goToStep };
}

/** Class Settings under the top bar, with the classes where the student list would be. The address says which class and
    tab, so a reload or Back returns to them. */
export function ClassSettingsPage() {
  useTitle('FullVision — Class Settings');
  const isWaiting = useDoor(isLocked);
  const { isNew, isComing, of, open, tab, go, goToOpen, step, goToStep } = usePlace();
  const [isStep, setIsStep] = useState(false);
  const navigate = useNavigate();
  const { box, onGuard } = useGuard();
  const startNew = () => void navigate({ to: CLASS_SETTINGS_PAGE, search: { manage: 'new' } }).catch(reportError);
  const { openGradebook, openStudent, settle, leave } = useOpening(go);
  if (isNew)
    return (
      <Shell isWaiting={isWaiting}>
        <Frame here="Class Settings" whose="New Class">
          <NewClassPage
            onChoose={classId => go(classId, 'details')}
            onMade={classId => void settle(classId).catch(reportError)}
            step={step}
            onStep={goToStep}
            onCancel={() => (open ? go(open, 'details') : leave())}
          />
        </Frame>
      </Shell>
    );
  if (isComing) return <Coming />;
  return (
    <Shell isWaiting={isWaiting}>
      {of ? (
        <Frame here="Class Settings" whose={isStep ? of.name : undefined}>
          <ClassSettings
            of={of}
            tab={tab}
            onGo={go}
            onOpenGradebook={classId => void openGradebook(classId).catch(reportError)}
            onOpenStudent={(classId, id) => void openStudent(classId, id).catch(reportError)}
            onGuard={onGuard}
            onStep={setIsStep}
            onGone={goToOpen}
            onNew={startNew}
            site={todayAt('')}
          />
        </Frame>
      ) : (
        <NoClasses />
      )}
      {box}
    </Shell>
  );
}
