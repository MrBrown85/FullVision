import { useEffect, useEffectEvent, useRef } from 'react';
import type { AssessmentId } from '../data-api/ids.ts';
import { toCompetencyId } from '../data-api/ids.ts';
import { readChoosable } from '../data-api/choosable.ts';
import { quizSetsPoints } from '../data-api/quizMaking.ts';
import { isSame } from '../data-api/same.ts';
import { useDoor, useUnsaved } from '../data-api/useDoor.ts';
import { saveWorkAsked } from '../data-api/workAsked.ts';
import { discardQuestion } from '../features/new-assessment/model/draft.ts';
import { LABELS } from '../features/new-assessment/model/labels.ts';
import type { QuizOn } from '../features/new-assessment/web/NewAssessment.tsx';
import type { Form } from '../features/new-assessment/web/useNewAssessment.tsx';
import { totalPoints } from '../features/quizzes/model/problems.ts';
import { Maker } from '../features/quizzes/web/making/Maker.tsx';
import type { FormSays, KeptQuiz, Maker as MakerOf } from '../features/quizzes/web/making/useMaking.ts';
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

/** What students are asked to send isn't saved while the piece is a quiz, so it goes once the quiz is off. */
function saveWork({ classId, draft, form }: Form, id: AssessmentId) {
  const { first } = form;
  if (isSame(draft.work, first.work)) return;
  saveWorkAsked(classId, id, draft.work, draft.together.way, { way: first.together.way, due: first.due });
}

/** The quiz as it was left, with the points typed before it set them. */
export interface LeftQuiz {
  readonly quiz: KeptQuiz;
  readonly points: string | null;
}

/** How long New Quiz waits for the class's scores. */
const LONGEST_WAIT = 5000;

/** New Quiz makes the form a quiz once the class is known to take them. Past the wait the teacher may be well into an
    assessment with none. */
function useStart(maker: MakerOf, isWanted: boolean, wasStarted: boolean, isOpen: boolean) {
  const { isOffered } = maker;
  const isStarted = useRef(wasStarted);
  const start = useEffectEvent(() => {
    if (isStarted.current) return;
    isStarted.current = true;
    maker.start();
  });
  useEffect(() => {
    if (isWanted && isOffered) start();
  }, [isWanted, isOffered]);
  useEffect(() => {
    if (!isWanted || !isOpen) return;
    const timer = setTimeout(() => (isStarted.current = true), LONGEST_WAIT);
    return () => clearTimeout(timer);
  }, [isWanted, isOpen]);
}

/** The quiz on the form: New Quiz starts one, and a saved one is there to change. It is saved after its assessment. */
export function useQuizOn(form: Form, isWanted: boolean, was: LeftQuiz | null) {
  const { classId, draft, editing } = form;
  const maker = useMaking(useSays(form), editing?.id ?? null, was?.quiz);
  const { making, opened, isTyped } = maker;
  useUnsaved(`quiz|${classId}`, isTyped);
  useStart(maker, isWanted, was !== null, form.readiness === 'ready');
  const setsPoints = useDoor(() => quizSetsPoints(classId, editing?.id ?? null));
  const total = making && draft.scoring === 'points' && setsPoints ? String(totalPoints(making.quiz)) : null;
  const typedPoints = useTiedPoints(form, total, was?.points ?? null);

  const isTakenOff = Boolean(opened?.isSaved) && !making;
  const on: QuizOn = {
    card:
      making || !opened ? (
        <Card>
          <Maker maker={maker} />
        </Card>
      ) : null,
    isTakenOff,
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
      if (isTakenOff) saveWork(form, id);
      if (!editing) maker.startAgain();
    },
  };
}
