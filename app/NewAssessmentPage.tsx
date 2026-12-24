import { Navigate, useBlocker, useRouter, useSearch } from '@tanstack/react-router';
import type { MouseEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import { readOpened } from '../data-api/assessmentEdit.ts';
import type { AssessmentId, ClassId } from '../data-api/ids.ts';
import { assessmentIdNow, toCompetencyId } from '../data-api/ids.ts';
import { fieldsOf } from '../data-api/check.ts';
import { readClassProblem } from '../data-api/classes.ts';
import { readRubrics } from '../data-api/newAssessment.ts';
import { CLASS_NOT_READ } from '../data-api/notRead.ts';
import { quizStartsOnPoints } from '../data-api/quizMaking.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { NO_LINK } from '../features/new-assessment/model/draft.ts';
import { LABELS } from '../features/new-assessment/model/labels.ts';
import { isWhole } from '../features/new-assessment/model/ready.ts';
import type { SavedWork } from '../features/new-assessment/model/afterSave.ts';
import { followSave } from '../features/new-assessment/web/AfterSave.tsx';
import { NewAssessment } from '../features/new-assessment/web/NewAssessment.tsx';
import type { Form, FormFor } from '../features/new-assessment/web/useNewAssessment.tsx';
import { useNewAssessment } from '../features/new-assessment/web/useNewAssessment.tsx';
import { Failed } from './Failed.tsx';
import { noteMade } from './justMade.ts';
import { forgetLeft, leaveForCategories, leftHere } from './leftForm.ts';
import { Opening } from './Opening.tsx';
import { CHECK, NOT_LOADED, NOT_OPEN } from './notOpen.ts';
import { categoriesAt, NEW_ASSESSMENT_PAGE } from './pages.ts';
import { say } from './SavedMessage.tsx';
import { useClassFor } from './useClassFor.ts';
import type { LeftQuiz } from './useQuizOn.tsx';
import { useQuizOn } from './useQuizOn.tsx';
import { useTitle } from './useTitle.ts';

/** A new assessment for the class the address names, or the open one, or with `edit` one of its own to change. It stays
    that class's while it is filled in. */
export function NewAssessmentPage() {
  const { course, edit, competencies, assigned, due, rubric, quiz, copy } = useSearch({
    from: `/frame${NEW_ASSESSMENT_PAGE}`,
  });
  const answer = useClassFor(course);
  useTitle(edit ? 'FullVision — Edit Assessment' : 'FullVision — New Assessment');
  if (answer === 'opening') return <Opening />;
  if (typeof answer === 'string')
    return (
      <Failed title={NOT_OPEN[answer].title} isLasting={answer === 'not theirs' || answer === 'archived'}>
        {NOT_OPEN[answer].why}
      </Failed>
    );
  const { classId } = answer;
  const link = {
    rubricId: readRubrics(classId).find(({ id }) => id === rubric)?.id ?? null,
    competencyIds: (competencies ?? '').split(',').filter(Boolean).map(toCompetencyId),
    assigned: assigned ?? '',
    due: due ?? '',
    ...(quiz && { quizScoring: quizStartsOnPoints(classId) ? ('points' as const) : ('competencies' as const) }),
  };
  if (!edit) return <ForClass key={classId} classId={classId} link={link} edit={null} />;
  return <ToEdit key={`${classId}|${edit}`} classId={classId} id={edit} isToCopy={copy !== undefined} />;
}

/** Work to change, once its class is here. One no longer in the class goes to the class's list. */
function ToEdit(props: { readonly classId: ClassId; readonly id: AssessmentId; readonly isToCopy: boolean }) {
  const { classId, id, isToCopy } = props;
  const now = useDoor(() => assessmentIdNow(id));
  const isThere = useDoor(() => readOpened(classId, now) !== null);
  const isHere = useDoor(() => isWhole(classId));
  if (isThere) return <ForClass classId={classId} link={NO_LINK} edit={now} isToCopy={isToCopy} />;
  return isHere ? <Navigate to="/assignments" replace /> : <Opening />;
}

const classOf = (search: unknown): unknown => fieldsOf(search)['course'];

/** Leaving asks first while something would be lost, whichever way the teacher goes. */
function useLeave(form: Form, mayLeave: () => Promise<boolean>) {
  const router = useRouter();
  const isSaved = useRef(false);
  const isKept = useRef(false);
  useBlocker({
    // Help opening beside the form is a move too, to the same page.
    shouldBlockFn: async ({ current, next }) =>
      (next.pathname !== current.pathname || classOf(next.search) !== classOf(current.search)) &&
      !isSaved.current &&
      !isKept.current &&
      !(await mayLeave()),
    enableBeforeUnload: false,
  });
  // Back in the Gradebook, the keyboard is on the button that opened this. On Assignments it is on the changed card's ⋯.
  const edited = form.editing?.id;
  useEffect(
    () => () => {
      if (document.activeElement === document.body)
        document
          .querySelector<HTMLElement>(
            edited ? `[data-more="${CSS.escape(edited)}"]` : `a[href^="${NEW_ASSESSMENT_PAGE}"]`,
          )
          ?.focus();
    },
    [edited],
  );
  const leave = () => {
    if (router.history.canGoBack()) router.history.back();
    else router.navigate({ to: '/gradebook', replace: true }).catch(reportError);
  };
  const leaveSaved = (work: SavedWork, isMore: boolean) => {
    if (isSaved.current) return; // it is going already
    followSave(work, say);
    if (isMore) return;
    isSaved.current = true;
    if (!form.editing) noteMade(form.draft.id);
    leave();
  };
  const leaveKept = (event: MouseEvent<HTMLAnchorElement>, quiz: LeftQuiz, isTyped: boolean) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return; // a tab of its own leaves nothing
    event.preventDefault();
    isKept.current = true;
    leaveForCategories(router.history, { form: form.form, quiz }, isTyped);
  };
  return { leave, leaveSaved, leaveKept };
}

function ForClass(props: FormFor) {
  const router = useRouter();
  const [left] = useState(() => leftHere(router.history, props.classId));
  useEffect(forgetLeft, []);
  const form = useNewAssessment({ ...props, kept: left?.form, say });
  const quiz = useQuizOn(form, props.link.quizScoring !== undefined, left?.quiz ?? null);
  const { leave, leaveSaved, leaveKept } = useLeave(form, quiz.mayLeave);
  const { classId } = props;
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
      quiz={quiz}
      onSaved={(work, isMore) => {
        // First, so a copy for another class takes the quiz too.
        quiz.onSaved(work.saved.id);
        leaveSaved(work, isMore);
      }}
      onCategories={event => leaveKept(event, quiz.left(), form.isTyped || quiz.isTyped)}
      categoriesPage={categoriesAt(form.classId)}
    />
  );
}
