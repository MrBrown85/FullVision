import { useNavigate, useSearch } from '@tanstack/react-router';
import { useEffect } from 'react';
import { readEveryClass } from '../data-api/classDetails.ts';
import { toAssessmentId, toStudentId } from '../data-api/ids.ts';
import { isLocked, openClass, openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import type { QuizView } from '../features/quizzes/model/card.ts';
import { quizShowAt, viewAt } from '../features/quizzes/model/card.ts';
import { QuizCard } from '../features/quizzes/web/QuizCard.tsx';
import type { Place } from '../features/quizzes/web/useGrading.ts';
import { NoClasses } from './NoClasses.tsx';
import { QUIZZES_PAGE } from './pages.ts';
import { Shell } from './Shell.tsx';
import { useTitle } from './useTitle.ts';

/** One quiz's answers under the top bar. The address says the class, the quiz, and the way of grading with the student or
    question that is open, so a reload or Back returns to them, and a link can open any one. `changed` lists only the
    students whose grade has changed, and `show` those the Assignments page's Show means. */
export function QuizzesPage() {
  const asked: Readonly<Record<string, unknown>> = useSearch({ strict: false });
  const classes = useDoor(readEveryClass);
  const open = useDoor(openClassId);
  const isWaiting = useDoor(isLocked);
  const navigate = useNavigate();
  useTitle('FullVision — Quiz');
  const named = classes.find(({ id, firstId }) => id === asked['course'] || firstId === asked['course']);
  const classId = named?.id ?? open;
  useEffect(() => {
    if (classId && classId !== open) openClass(classId).catch(reportError);
  }, [classId, open]);
  const assessmentId = asked['open'] ? toAssessmentId(asked['open']) : null;
  const go = (search: Readonly<Record<string, unknown>>) =>
    void navigate({
      to: QUIZZES_PAGE,
      search: { course: classId, open: assessmentId, ...search },
      replace: true,
    }).catch(reportError);
  const show = quizShowAt(asked['show']);
  // They go on through every press here, until Show All.
  const listed = { ...(asked['changed'] ? { changed: 1 } : {}), ...(show && { show }) };
  return (
    <Shell isWaiting={isWaiting}>
      {!classId && <NoClasses />}
      {/* Afresh for another quiz, so nothing of the last one stays. */}
      {classId && classId === open && assessmentId && (
        <QuizCard
          key={`${classId}|${assessmentId}`}
          classId={classId}
          assessmentId={assessmentId}
          place={placeOf(asked)}
          onlyChanged={Boolean(asked['changed'])}
          show={show}
          onGo={place => go({ ...listed, ...place })}
          onShowAll={() => go({ ...asked, changed: undefined, show: undefined })}
        />
      )}
    </Shell>
  );
}

function placeOf({ view, student, question }: Readonly<Record<string, unknown>>): Place {
  const isView = (name: unknown): name is QuizView => viewAt(name, 'levels') === name;
  return {
    ...(isView(view) && { view }),
    ...(student ? { student: toStudentId(student) } : {}),
    ...(typeof question === 'string' && { question }),
  };
}
