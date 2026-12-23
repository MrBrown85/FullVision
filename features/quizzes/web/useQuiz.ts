import { useEffect, useState } from 'react';
import { readObservationsState } from '../../../data-api/classObservations.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import type { QuizAnswersCame } from '../../../data-api/quizzes.ts';
import { loadQuizAnswers, readQuiz } from '../../../data-api/quizzes.ts';
import { trySavingAgain } from '../../../data-api/saving.ts';
import { useDoor } from '../../../data-api/useDoor.ts';

/** A quiz's answers, asked for afresh each time its page opens. `came` is null while they are on their way. What was
    asked for an earlier quiz says nothing here. */
export function useQuiz(classId: ClassId, assessmentId: AssessmentId) {
  const classState = useDoor(() => readObservationsState(classId));
  const quiz = useDoor(() => readQuiz(classId, assessmentId));
  const [asks, setAsks] = useState(1);
  const [last, setLast] = useState<{ readonly of: string; readonly came: QuizAnswersCame } | null>(null);
  const of = [classId, assessmentId, asks].join('|');
  useEffect(() => {
    if (classState !== 'here') return;
    let isCurrent = true;
    loadQuizAnswers(classId, assessmentId)
      .then(came => isCurrent && setLast({ of, came }))
      .catch(reportError);
    return () => {
      isCurrent = false;
    };
  }, [classId, assessmentId, classState, of]);
  const came = classState === 'failed' ? 'failed' : last?.of === of ? last.came : null;
  const tryAgain = () => {
    trySavingAgain(); // a class that didn't load is asked for again too
    setAsks(asks + 1);
  };
  return { quiz, came, tryAgain };
}
