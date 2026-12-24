import { useEffect, useEffectEvent, useRef } from 'react';
import type { AssessmentId } from '../data-api/ids.ts';
import { toCompetencyId } from '../data-api/ids.ts';
import { readChoosable } from '../data-api/choosable.ts';
import { useDoor, useUnsaved } from '../data-api/useDoor.ts';
import { discardQuestion } from '../features/new-assessment/model/draft.ts';
import { LABELS } from '../features/new-assessment/model/labels.ts';
import type { QuizOn } from '../features/new-assessment/web/NewAssessment.tsx';
import type { Form } from '../features/new-assessment/web/useNewAssessment.tsx';
import { totalPoints } from '../features/quizzes/model/problems.ts';
import { Maker } from '../features/quizzes/web/making/Maker.tsx';
import type { FormSays, KeptQuiz } from '../features/quizzes/web/making/useMaking.ts';
import { useMaking } from '../features/quizzes/web/making/useMaking.ts';
import { Card } from '../ui/Card.tsx';

/** The assessment as its form stands, for the quiz on it. */
function useSays({ classId, draft }: Form): FormSays {
  const choosable = useDoor(() => readChoosable(classId));
  const { scoring, competencyIds, together, due, rubricId } = draft;
  const isScored = scoring === 'competencies' || scoring === 'points' || scoring === 'complete';
  // Rubric with none chosen is stored as levels on each competency.
  const isBare = scoring === 'rubric' && !rubricId;
  return {
    classId,
    scoring: isScored ? scoring : isBare ? 'competencies' : 'other',
    competencyIds: choosable
      .filter(({ id }) => competencyIds.includes(id))
      .map(({ storedAs }) => toCompetencyId(storedAs)),
    isAlone: together.way === 'individual',
    due,
  };
}

/** On Points the quiz is worth its questions' points. What was there comes back when it lets go. */
function useTiedPoints({ draft, change }: Form, total: string | null, was: string | null) {
  const typed = useRef(was);
  const tie = useEffectEvent((to: string | null) => {
    if (to !== null) typed.current ??= draft.points;
    const points = to ?? typed.current;
    if (to === null) typed.current = null;
    if (points !== null && points !== draft.points) change({ points });
  });
  useEffect(() => tie(total), [total]);
  return typed;
}

/** The quiz as it was left, with the points typed before it set them. */
export interface LeftQuiz {
  readonly quiz: KeptQuiz;
  readonly points: string | null;
}

/** The quiz on the form: New Quiz starts one, and a saved one is there to change. It is saved after its assessment. */
export function useQuizOn(form: Form, isWanted: boolean, was: LeftQuiz | null) {
  const { classId, draft, editing } = form;
  const maker = useMaking(useSays(form), editing?.id ?? null, was?.quiz);
  const { making, opened, isOffered, isTyped } = maker;
  useUnsaved(`quiz|${classId}`, isTyped);
  const isStarted = useRef(was !== null);
  const start = useEffectEvent(() => {
    if (isStarted.current) return;
    isStarted.current = true;
    maker.start();
  });
  useEffect(() => {
    if (isWanted && isOffered) start();
  }, [isWanted, isOffered]);

  const total = making && draft.scoring === 'points' ? String(totalPoints(making.quiz)) : null;
  const typedPoints = useTiedPoints(form, total, was?.points ?? null);

  const on: QuizOn = {
    card:
      making || !opened ? (
        <Card>
          <Maker maker={maker} />
        </Card>
      ) : null,
    mayBeSaved: maker.mayBeSaved,
    pointsSetBy: total === null ? '' : 'The quiz sets this: it is the total of its questions’ points.',
  };
  return {
    ...on,
    isTyped,
    left: (): LeftQuiz => ({ quiz: maker.asItIs, points: typedPoints.current }),
    mayLeave: async () =>
      isTyped
        ? form.ask({
            ...discardQuestion(draft, editing !== null),
            yes: LABELS.discard,
            no: LABELS.keepEditing,
            isDanger: true,
          })
        : form.mayLeave(),
    onSaved: (id: AssessmentId) => {
      maker.save(id);
      if (!editing) maker.startAgain();
    },
  };
}
