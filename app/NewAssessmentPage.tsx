import { useBlocker, useRouter, useSearch } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import type { ClassId, CompetencyId } from '../data-api/ids.ts';
import { toCompetencyId } from '../data-api/ids.ts';
import { fieldsOf } from '../data-api/check.ts';
import { readClassProblem } from '../data-api/classes.ts';
import { CLASS_NOT_READ } from '../data-api/notRead.ts';
import { LABELS } from '../features/new-assessment/model/labels.ts';
import { NewAssessment } from '../features/new-assessment/web/NewAssessment.tsx';
import { useNewAssessment } from '../features/new-assessment/web/useNewAssessment.tsx';
import { Failed } from './Failed.tsx';
import { goOut } from './goOut.ts';
import { noteMade } from './justMade.ts';
import { Opening } from './Opening.tsx';
import { CHECK, NOT_LOADED, NOT_OPEN } from './notOpen.ts';
import { NEW_ASSESSMENT_PAGE, todayAt } from './pages.ts';
import { useClassFor } from './useClassFor.ts';
import { useTitle } from './useTitle.ts';

/** A new assessment for the class the address names, or the open one. It stays that class's while it is filled in. */
export function NewAssessmentPage() {
  const { course, competencies } = useSearch({ from: `/frame${NEW_ASSESSMENT_PAGE}` });
  const answer = useClassFor(course);
  useTitle('FullVision — New Assessment');
  if (answer === 'opening') return <Opening />;
  if (typeof answer === 'string')
    return (
      <Failed title={NOT_OPEN[answer].title} isLasting={answer === 'not theirs' || answer === 'archived'}>
        {NOT_OPEN[answer].why}
      </Failed>
    );
  const linked = (competencies ?? '').split(',').filter(Boolean).map(toCompetencyId);
  return <ForClass key={answer.classId} classId={answer.classId} linked={linked} />;
}

const classOf = (search: unknown): unknown => fieldsOf(search)['course'];

function ForClass({ classId, linked }: { readonly classId: ClassId; readonly linked: readonly CompetencyId[] }) {
  const router = useRouter();
  const form = useNewAssessment(classId, linked);
  const isCreated = useRef(false);
  useBlocker({
    // Help opening beside the form is a move too, to the same page.
    shouldBlockFn: async ({ current, next }) =>
      (next.pathname !== current.pathname || classOf(next.search) !== classOf(current.search)) &&
      !isCreated.current &&
      !(await form.mayLeave()),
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
    if (isCreated.current) return; // it is going already
    isCreated.current = isMade;
    if (isMade) noteMade(form.draft.id);
    if (router.history.canGoBack()) router.history.back();
    else router.navigate({ to: '/gradebook', replace: true }).catch(reportError);
  };
  if (form.readiness === 'coming') return <Opening />;
  if (form.readiness === 'not allowed')
    return (
      <Failed title={LABELS.newAssessment} isLasting>
        {LABELS.notAllowed}
      </Failed>
    );
  if (form.readiness === 'failed')
    return (
      <Failed title={NOT_LOADED}>
        {readClassProblem(classId) === 'offline' ? CLASS_NOT_READ.offline.title : CHECK}
      </Failed>
    );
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
