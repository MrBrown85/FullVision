import { useNavigate, useSearch } from '@tanstack/react-router';
import { readEveryClass } from '../data-api/classDetails.ts';
import type { StudentId } from '../data-api/ids.ts';
import { isLocked, openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import type { QuizView } from '../features/quizzes/model/card.ts';
import { quizShowAt, viewAt } from '../features/quizzes/model/card.ts';
import { QuizCard } from '../features/quizzes/web/QuizCard.tsx';
import type { Place } from '../features/quizzes/web/useGrading.ts';
import { useLeavesQuiz } from './leftQuiz.ts';
import { NoClasses } from './NoClasses.tsx';
import { QUIZZES_PAGE } from './pages.ts';
import { Shell } from './Shell.tsx';
import { useLinkedClass } from './useLinkedClass.ts';
import { useTitle } from './useTitle.ts';

/** One quiz's answers under the top bar. The address says the class, the quiz, and the way of grading with the student or
    question that is open, so a reload or Back returns to them, and a link can open any one. `changed` lists only the
    students whose grade has changed, and `show` those the Assignments page's Show means. */
export function QuizzesPage() {
  const asked = useSearch({ from: QUIZZES_PAGE });
  const classes = useDoor(readEveryClass);
  const open = useDoor(openClassId);
  const isWaiting = useDoor(isLocked);
  const navigate = useNavigate();
  useTitle('FullVision — Quiz');
  const named = classes.find(({ id, firstId }) => id === asked.course || firstId === asked.course);
  const classId = named?.id ?? open;
  useLinkedClass(classId === open ? null : classId);
  const assessmentId = asked.open;
  const go = (search: typeof asked) =>
    void navigate({
      to: QUIZZES_PAGE,
      search: { ...search, course: classId ?? undefined, open: assessmentId },
      replace: true,
    }).catch(reportError);
  const show = quizShowAt(asked.show);
  // They go on through every press here, until Show All.
  const listed = { ...(asked.changed && { changed: '1' }), ...(show && { show }) };
  const leave = useLeavesQuiz(
    classId && assessmentId ? { classId, assessmentId, studentId: asked.student ?? null, show: show ?? null } : null,
  );
  return (
    <Shell isWaiting={isWaiting}>
      {!classId && <NoClasses />}
      {/* Afresh for another quiz, so nothing of the last one stays. */}
      {classId && classId === open && assessmentId && (
        <QuizCard
          key={`${classId}|${assessmentId}`}
          classId={classId}
          assessmentId={assessmentId}
          place={placeOf(asked.view, asked.student, asked.question)}
          onlyChanged={Boolean(asked.changed)}
          show={show}
          onGo={place => go({ ...listed, ...place })}
          onBack={leave}
          onShowAll={() => go({ ...asked, changed: undefined, show: undefined })}
        />
      )}
    </Shell>
  );
}

function placeOf(view: string | undefined, student: StudentId | undefined, question: string | undefined): Place {
  const isView = (name: unknown): name is QuizView => viewAt(name, 'levels') === name;
  return {
    ...(isView(view) && { view }),
    ...(student && { student }),
    ...(question && { question }),
  };
}
