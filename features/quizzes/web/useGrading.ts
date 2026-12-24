import { useState } from 'react';
import type { AssessmentId, ClassId, CompetencyId, StudentId } from '../../../data-api/ids.ts';
import type { Saved } from '../../../data-api/marks.ts';
import { refusedWords } from '../../../data-api/marks.ts';
import type { QuizPlan, QuizStep } from '../../../data-api/quizConfirm.ts';
import { readQuizPlan, stepKeys } from '../../../data-api/quizConfirm.ts';
import { forgetRowPoints } from '../../../data-api/quizQuestions.ts';
import type { Quiz } from '../../../data-api/quizzes.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { Ask } from '../../../ui/useQuestion.tsx';
import type { QuizView } from '../model/card.ts';

/** Where the page is, as its address says. */
export interface Place {
  readonly view?: QuizView;
  readonly student?: StudentId;
  readonly question?: string;
}

/** What every part of the card needs to grade the quiz. */
export interface Grading {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  readonly title: string;
  readonly quiz: Quiz;
  readonly plan: QuizPlan;
  /** Levels moved from their suggestion and not confirmed. They go when the page does. */
  readonly steps: readonly QuizStep[];
  readonly stepTo: (studentId: StudentId, competencyId: CompetencyId, at: number | null) => void;
  readonly clearSteps: () => void;
  /** What was just done, until the next thing is. */
  readonly said: string;
  readonly say: (words: string) => void;
  /** Does something, and takes away what the last thing said and its Undo. */
  readonly act: (work: () => Promise<unknown> | Saved | void) => Promise<void>;
  readonly ask: Ask;
  readonly go: (place: Place) => void;
}

interface Of {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  readonly title: string;
  readonly quiz: Quiz;
  readonly ask: Ask;
  readonly go: (place: Place) => void;
}

const isRefused = (answer: unknown): answer is Saved =>
  typeof answer === 'object' && answer !== null && 'saved' in answer && answer.saved === false;

/** Null for the moment between a quiz and its plan. */
export function useGrading(of: Of): Grading | null {
  const { classId, assessmentId } = of;
  const [steps, setSteps] = useState<readonly QuizStep[]>([]);
  const [said, say] = useState('');
  const plan = useDoor(() => readQuizPlan(classId, assessmentId, stepKeys(steps)));
  const stepTo: Grading['stepTo'] = (studentId, competencyId, at) =>
    setSteps(now => [
      ...now.filter(each => each.studentId !== studentId || each.competencyId !== competencyId),
      ...(at === null ? [] : [{ studentId, competencyId, at }]),
    ]);
  const act: Grading['act'] = async work => {
    say('');
    forgetRowPoints(classId, assessmentId);
    try {
      const answer = await work();
      if (isRefused(answer)) say(refusedWords(answer));
    } catch (failure) {
      reportError(failure);
    }
  };
  return plan && { ...of, plan, steps, stepTo, clearSteps: () => setSteps([]), said, say, act };
}
