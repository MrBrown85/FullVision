import { useBlocker, useRouter, useSearch } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import type { ClassId, CompetencyId } from '../data-api/ids.ts';
import { toClassId, toCompetencyId } from '../data-api/ids.ts';
import { openClass, openClassId } from '../data-api/open.ts';
import { NewAssessment } from '../features/new-assessment/web/NewAssessment.tsx';
import { useNewAssessment } from '../features/new-assessment/web/useNewAssessment.tsx';
import { NEW_ASSESSMENT_PAGE, todayAt } from './pages.ts';
import { useTitle } from './useTitle.ts';

/** A new assessment for the class the address names, or the open one. It stays that class's while it is filled in. */
export function NewAssessmentPage() {
  const { course, competencies } = useSearch({ from: `/frame${NEW_ASSESSMENT_PAGE}` });
  const [classId, setClassId] = useState(() => {
    const open = openClassId();
    return !course || course === open ? open : null;
  });
  useTitle('FullVision — New Assessment');
  useEffect(() => {
    if (classId || !course) return;
    openClass(toClassId(course))
      .catch(reportError)
      .finally(() => setClassId(openClassId()));
  }, [classId, course]);
  return (
    classId && (
      <ForClass classId={classId} linked={(competencies ?? '').split(',').filter(Boolean).map(toCompetencyId)} />
    )
  );
}

function ForClass({ classId, linked }: { readonly classId: ClassId; readonly linked: readonly CompetencyId[] }) {
  const router = useRouter();
  const form = useNewAssessment(classId, linked);
  useBlocker({
    // Help opening beside the form is a move too, to the same page.
    shouldBlockFn: async ({ current, next }) => next.pathname !== current.pathname && !(await form.mayLeave()),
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
  const leave = () => {
    if (router.history.canGoBack()) router.history.back();
    else router.navigate({ to: '/gradebook', replace: true }).catch(reportError);
  };
  return (
    <NewAssessment
      form={form}
      onLeave={leave}
      fullForm={todayAt('/assignments', { course: classId, new: '1' })}
      categoriesPage={todayAt('/dashboard', { course: classId, manage: 'grading' })}
    />
  );
}
