// The way back from a quiz's page: to the page it was opened from, still on the cell or the card it was opened on.
import { useRouter } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import type { AssessmentId, ClassId, StudentId } from '../data-api/ids.ts';

interface LeftQuiz {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  /** The student it ended on. */
  readonly studentId: StudentId | null;
  /** What the Assignments page was showing. */
  readonly show: string | null;
}

let left: (LeftQuiz & { readonly from: number }) | null = null;

const usePlace = (): number => useRouter().history.location.state.__TSR_index;

/** Called on the quiz's page. It answers with Back: past every step the page itself made, or with nothing behind it to the
    quiz's card. */
export function useLeavesQuiz(quiz: LeftQuiz | null): () => void {
  const router = useRouter();
  const [opened] = useState(usePlace());
  const [last, setLast] = useState(quiz?.studentId ?? null);
  if (quiz?.studentId && quiz.studentId !== last) setLast(quiz.studentId);
  useEffect(() => {
    if (quiz) left = { ...quiz, studentId: quiz.studentId ?? last, from: opened - 1 };
  });
  return () => {
    const back = opened - 1 - router.history.location.state.__TSR_index;
    if (opened > 0) router.history.go(back);
    else if (quiz) {
      const search = { course: quiz.classId, open: quiz.assessmentId };
      router.navigate({ to: '/assignments', search, replace: true }).catch(reportError);
    }
  };
}

/** The quiz just left, on the page it was opened from. Null on any other. */
export function useBackFromQuiz(classId: ClassId): LeftQuiz | null {
  const place = usePlace();
  const [back] = useState(() => (left?.classId === classId && left.from === place ? left : null));
  useEffect(() => {
    left = null;
  }, []);
  return back;
}
