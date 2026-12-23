import { useNavigate, useSearch } from '@tanstack/react-router';
import { useEffect } from 'react';
import { readEveryClass } from '../data-api/classDetails.ts';
import { toAssessmentId, toQuestionId, toStudentId } from '../data-api/ids.ts';
import { isLocked, openClass, openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { QuizCard } from '../features/quizzes/web/QuizCard.tsx';
import { NoClasses } from './NoClasses.tsx';
import { QUIZZES_PAGE, todayAt } from './pages.ts';
import { Shell } from './Shell.tsx';
import { useTitle } from './useTitle.ts';

/** One quiz's answers under the top bar. The address says the class, the quiz and the student, so a reload or Back
    returns to them, and a link can open any one. */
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
  const assessmentId = toAssessmentId(asked['open'] ?? '');
  const { student, question } = asked;
  return (
    <Shell isWaiting={isWaiting}>
      {!classId && <NoClasses />}
      {/* Afresh for another quiz, so nothing of the last one stays. */}
      {classId && classId === open && (
        <QuizCard
          key={`${classId}|${assessmentId}`}
          classId={classId}
          assessmentId={assessmentId}
          asked={{ student: student ? toStudentId(student) : null, question: question ? toQuestionId(question) : null }}
          onOpen={id =>
            void navigate({
              to: QUIZZES_PAGE,
              search: { course: classId, open: assessmentId, student: id },
              replace: true,
            }).catch(reportError)
          }
          todayPage={id => todayAt('/assignments', { course: classId, open: assessmentId, ...(id && { student: id }) })}
        />
      )}
    </Shell>
  );
}
