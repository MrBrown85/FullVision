import { useBlocker, useRouter, useSearch } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import type { ClassId, CompetencyId } from '../data-api/ids.ts';
import { toClassId, toCompetencyId } from '../data-api/ids.ts';
import { openClass, openClassId } from '../data-api/open.ts';
import { NewAssessment } from '../features/new-assessment/web/NewAssessment.tsx';
import { useNewAssessment } from '../features/new-assessment/web/useNewAssessment.tsx';
import { Failed } from './Failed.tsx';
import { noteReturn } from './gradebookLeft.ts';
import { goOut } from './goOut.ts';
import { NEW_ASSESSMENT_PAGE, todayAt } from './pages.ts';
import { useTitle } from './useTitle.ts';

/** A new assessment for the class the address names, or the open one. It stays that class's while it is filled in. */
export function NewAssessmentPage() {
  const { course, competencies } = useSearch({ from: `/frame${NEW_ASSESSMENT_PAGE}` });
  const [classId, setClassId] = useState(() => {
    const open = openClassId();
    return !course || course === open ? open : null;
  });
  const [isShut, setIsShut] = useState(false);
  useTitle('FullVision — New Assessment');
  useEffect(() => {
    if (classId || !course) return;
    openClass(toClassId(course))
      .then(isOpen => (isOpen ? setClassId(openClassId()) : setIsShut(true)))
      .catch((error: unknown) => {
        setIsShut(true);
        reportError(error);
      });
  }, [classId, course]);
  if (isShut)
    return <Failed title="This Class Can’t Be Opened">It was deleted, or it isn’t one of your classes.</Failed>;
  return (
    classId && (
      <ForClass classId={classId} linked={(competencies ?? '').split(',').filter(Boolean).map(toCompetencyId)} />
    )
  );
}

function ForClass({ classId, linked }: { readonly classId: ClassId; readonly linked: readonly CompetencyId[] }) {
  const router = useRouter();
  const form = useNewAssessment(classId, linked);
  const isCreated = useRef(false);
  useBlocker({
    // Help opening beside the form is a move too, to the same page.
    shouldBlockFn: async ({ current, next, action }) => {
      if (next.pathname === current.pathname) return false;
      if (!(await form.mayLeave())) return true;
      if (next.pathname === '/gradebook' && action !== 'PUSH') noteReturn(isCreated.current);
      return false;
    },
    enableBeforeUnload: false,
  });
  // Back in the Gradebook, the keyboard is on the button that opened this.
  useEffect(
    () => () => {
      if (document.activeElement === document.body)
        document.querySelector<HTMLElement>(`a[href^="${NEW_ASSESSMENT_PAGE}"]`)?.focus();
    },
    [],
  );
  const leave = (isMade: boolean) => {
    isCreated.current = isMade;
    if (router.history.canGoBack()) router.history.back();
    else router.navigate({ to: '/gradebook', replace: true }).catch(reportError);
  };
  return (
    <NewAssessment
      form={form}
      onLeave={leave}
      fullForm={todayAt('/assignments', { course: form.classId, new: '1' })}
      onOut={event => goOut(event, form.mayLeave)}
      categoriesPage={todayAt('/dashboard', { course: form.classId, manage: 'grading' })}
    />
  );
}
