import { useNavigate } from '@tanstack/react-router';
import { hasQuiz } from '../data-api/grading.ts';
import type { ClassId } from '../data-api/ids.ts';
import type { OnGrade } from '../features/gradebook/web/gridContext.ts';
import { quizAt } from './pages.ts';

interface Grading<T> {
  readonly grade: (asked: T) => void;
}

/** The Grader, but for a quiz: that is graded on its own page, with the answers, starting at the same student. */
export function useQuizFirst<T extends Parameters<OnGrade>[0], G extends Grading<T>>(classId: ClassId, grading: G): G {
  const navigate = useNavigate();
  const grade = (asked: T) => {
    const { assessmentId, students, row } = asked;
    if (!hasQuiz(classId, assessmentId)) return grading.grade(asked);
    navigate({ href: quizAt(classId, assessmentId, { student: students[row]?.id }) }).catch(reportError);
  };
  return { ...grading, grade };
}
