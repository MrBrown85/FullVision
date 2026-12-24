import { useBlocker, useRouter, useSearch } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { textOf } from '../data-api/check.ts';
import { readEveryClass } from '../data-api/classDetails.ts';
import type { AssessmentId, ClassId } from '../data-api/ids.ts';
import { assessmentIdNow, toAssessmentId, toClassId } from '../data-api/ids.ts';
import { isLocked, openClass, openClassId } from '../data-api/open.ts';
import { readStudents } from '../data-api/students.ts';
import { useDoor } from '../data-api/useDoor.ts';
import type { GradeInOrder } from '../features/add-work/model/done.ts';
import { AddWork } from '../features/add-work/web/AddWork.tsx';
import { useAddWork } from '../features/add-work/web/useAddWork.ts';
import { handedFiles } from './handedFiles.ts';
import { NoClasses } from './NoClasses.tsx';
import { Shell } from './Shell.tsx';
import { useGrading } from './useGrading.tsx';
import { useMessages } from './useMessages.ts';
import { useTitle } from './useTitle.ts';

/** Add Work for the Class, in place of the page it opens from. The address says which class and assessment. */
export function AddWorkPage() {
  const asked: { readonly class?: unknown; readonly assessment?: unknown } = useSearch({ strict: false });
  const open = useDoor(openClassId);
  const isWaiting = useDoor(isLocked);
  useTitle('FullVision — Add Work for the Class');
  const classAsked = textOf(asked.class);
  // Either may still go by the id it had before the server named it.
  const known = useDoor(readEveryClass).find(({ id, firstId }) => id === classAsked || firstId === classAsked);
  const named = known?.id ?? (classAsked ? toClassId(classAsked) : open);
  const assessmentId = useDoor(() => assessmentIdNow(toAssessmentId(textOf(asked.assessment) || 'none')));
  /** Opened once: grading the second class's papers opens that one, and this must not take it back. */
  const [opened, setOpened] = useState<ClassId | null>(null);
  const toOpen = named === open || named === opened ? null : named;
  useEffect(() => {
    if (toOpen)
      openClass(toOpen)
        .then(() => setOpened(toOpen))
        .catch(reportError);
  }, [toOpen]);
  return (
    <Shell isWaiting={isWaiting}>
      {named ? (
        <ForAssessment key={`${classAsked}|${textOf(asked.assessment)}`} classId={named} assessmentId={assessmentId} />
      ) : (
        <NoClasses />
      )}
    </Shell>
  );
}

function ForAssessment(first: { readonly classId: ClassId; readonly assessmentId: AssessmentId }) {
  const router = useRouter();
  const [handed] = useState(handedFiles.take);
  const work = useAddWork(first, handed);
  const [grading, setGrading] = useState<(GradeInOrder & { readonly opener: HTMLElement }) | null>(null);
  useBlocker({
    // Help opening beside it, or the Grader over it, is a move too, to the same page.
    shouldBlockFn: async ({ current, next }) =>
      (next.pathname !== current.pathname || JSON.stringify(next.search) !== JSON.stringify(current.search)) &&
      !(await work.mayLeave()),
    enableBeforeUnload: () => work.isHeld,
  });
  const leave = () => {
    if (router.history.canGoBack()) router.history.back();
    else router.navigate({ to: '/assignments', replace: true }).catch(reportError);
  };
  return (
    <>
      <AddWork work={work} onLeave={leave} onGrade={(asked, opener) => setGrading({ ...asked, opener })} />
      {grading && <GradeScan {...grading} onClosed={() => setGrading(null)} />}
    </>
  );
}

/** The Grader on the students just added, in the scan's order. A second class is opened first. */
function GradeScan(props: GradeInOrder & { readonly opener: HTMLElement; readonly onClosed: () => void }) {
  const { classId, assessmentId, studentIds, opener, onClosed } = props;
  const { telling } = useMessages(classId);
  const { box, grade } = useGrading(classId, telling);
  const hasOpened = useRef(false);
  const isHere = useDoor(() => openClassId() === classId && !isLocked());
  useEffect(() => {
    if (!isHere) openClass(classId).catch(reportError);
  }, [classId, isHere]);
  useEffect(() => {
    if (!isHere || hasOpened.current) return;
    hasOpened.current = true;
    const all = readStudents(classId, 'lastName');
    grade({
      assessmentId,
      students: studentIds.flatMap(id => all.find(each => each.id === id) ?? []),
      row: 0,
      from: opener.getBoundingClientRect(),
      onClosed: () => {
        opener.focus({ preventScroll: true });
        onClosed();
      },
    });
  });
  return box;
}
