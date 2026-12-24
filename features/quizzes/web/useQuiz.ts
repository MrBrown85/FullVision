import { useEffect, useState } from 'react';
import { readClassState } from '../../../data-api/classes.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import type { QuizAnswersCame } from '../../../data-api/quizLoads.ts';
import { loadQuizAnswers } from '../../../data-api/quizLoads.ts';
import { readQuiz } from '../../../data-api/quizzes.ts';
import { trySavingAgain } from '../../../data-api/saving.ts';
import { useDoor } from '../../../data-api/useDoor.ts';

/** How often the answers are read again while the page is in use, so a student's new ones show. */
const AGAIN = 2 * 60_000;

/** A quiz's answers, asked for afresh each time its page opens. `came` is null while they are on their way. What was
    asked for an earlier quiz says nothing here. */
export function useQuiz(classId: ClassId, assessmentId: AssessmentId) {
  const state = useDoor(() => readClassState(classId));
  // A copy saved on this device is enough to ask for the answers.
  const classState = state === 'failed' || state === 'coming' ? state : 'here';
  const quiz = useDoor(() => readQuiz(classId, assessmentId));
  const [asks, setAsks] = useState(1);
  const [last, setLast] = useState<{ readonly of: string; readonly came: QuizAnswersCame } | null>(null);
  const of = [classId, assessmentId, asks].join('|');
  useEffect(() => {
    if (classState !== 'here') return undefined;
    let isCurrent = true;
    loadQuizAnswers(classId, assessmentId)
      .then(came => isCurrent && setLast({ of, came }))
      .catch(reportError);
    // One that doesn't come leaves what is here as it is, and the next may.
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') loadQuizAnswers(classId, assessmentId).catch(reportError);
    }, AGAIN);
    return () => {
      isCurrent = false;
      clearInterval(timer);
    };
  }, [classId, assessmentId, classState, of]);
  const came = classState === 'failed' ? 'failed' : last?.of === of ? last.came : null;
  const tryAgain = () => {
    trySavingAgain(); // a class that didn't load is asked for again too
    setAsks(asks + 1);
  };
  return { quiz, came, tryAgain };
}
