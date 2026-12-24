import { useNavigate } from '@tanstack/react-router';
import { hasQuiz } from '../data-api/grading.ts';
import type { ClassId } from '../data-api/ids.ts';
import type { OnGrade } from '../features/gradebook/web/gridContext.ts';
import { quizAt } from './pages.ts';

/** What the Assignments page's Show means, for a quiz's own page to list. */
export interface ShownBy {
  readonly listed?: string | undefined;
}

/** The Grader, but for a quiz: that is graded on its own page, with the answers, starting at the same student. */
export function useQuizFirst<T extends Parameters<OnGrade>[0], G extends { readonly grade: (asked: T) => void }>(
  classId: ClassId,
  grading: G & { readonly grade: (asked: T) => void },
) {
  const navigate = useNavigate();
  const grade = (asked: T & ShownBy) => {
    const { assessmentId, students, row, listed } = asked;
    if (!hasQuiz(classId, assessmentId)) return grading.grade(asked);
    navigate({ href: quizAt(classId, assessmentId, { student: students[row]?.id, show: listed }) }).catch(reportError);
  };
  return { ...grading, grade };
}
