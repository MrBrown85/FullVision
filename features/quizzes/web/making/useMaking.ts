import { useEffect, useEffectEvent, useState } from 'react';
import type { AssessmentId, ClassId } from '../../../../data-api/ids.ts';
import type { MadeQuiz } from '../../../../data-api/quizMade.ts';
import { lookForMaking, mayMakeQuiz } from '../../../../data-api/quizMaking.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import type { HeldQuiz } from '../../model/held.ts';
import {
  answeredOf,
  isHeldChanged,
  NO_QUIZ,
  READING,
  readHeld,
  savedHeld,
  settledHeld,
  startedQuiz,
  triedHeld,
} from '../../model/held.ts';
import { LABELS } from '../../model/labels.ts';
import type { Making } from '../../model/making.ts';
import type { MadeOn } from '../../model/problems.ts';

/** What the assessment's form says, for the quiz on it. */
export type FormSays = Omit<MadeOn, 'answered'>;

/** The quiz as it was when its form was left for a moment. */
export interface KeptQuiz {
  readonly held: HeldQuiz;
  readonly started: MadeQuiz | null;
}

/** Reads the saved quiz, once, or goes on with the one kept. */
function useHeld(classId: ClassId, assessmentId: AssessmentId | null, was: KeptQuiz | null) {
  const [isRead] = useState(Boolean(was?.held.opened));
  const [held, setHeld] = useState<HeldQuiz>(isRead && was ? was.held : assessmentId ? READING : NO_QUIZ);
  const show = useEffectEvent(setHeld);
  useEffect(() => {
    let isCurrent = true;
    const read = async () => {
      await lookForMaking(classId);
      if (!assessmentId || isRead) return;
      const found = await readHeld(classId, assessmentId);
      if (isCurrent) show(found);
    };
    read().catch(reportError);
    return () => {
      isCurrent = false;
    };
  }, [classId, assessmentId, isRead]);
  return [held, setHeld] as const;
}

/** The quiz on an assessment's form. `making` is null while the assessment has none. */
export function useMaking(says: FormSays, assessmentId: AssessmentId | null, was: KeptQuiz | null = null) {
  const { classId } = says;
  const [held, setHeld] = useHeld(classId, assessmentId, was);
  const { opened, making } = held;
  const [note, setNote] = useState('');
  const [started, setStarted] = useState<MadeQuiz | null>(was?.started ?? null);
  const isOffered = useDoor(() => mayMakeQuiz(classId));
  const on: MadeOn = { ...says, answered: answeredOf(held) };
  // A new quiz as it opened is nothing to lose.
  const isTyped = isHeldChanged(held) && JSON.stringify(making?.quiz) !== JSON.stringify(started);
  const update = (change: (now: Making) => Making) =>
    setHeld(now => (now.making ? { ...now, making: change(now.making) } : now));

  const start = () => {
    const quiz = startedQuiz(says);
    setStarted(quiz.quiz);
    setHeld(now => ({ ...now, making: quiz }));
  };
  const mayBeSaved = () => {
    const answer = triedHeld(held, on, assessmentId);
    setHeld(answer.held);
    setNote(answer.note);
    return answer.mayBeSaved;
  };
  return {
    on,
    assessmentId,
    opened,
    making,
    isOffered,
    isTyped,
    said: note || opened?.said || (opened ? '' : LABELS.readingQuiz),
    update,
    start,
    mayBeSaved,
    /** To go on with later. */
    asItIs: { held, started } satisfies KeptQuiz,
    /** Saves the quiz after its assessment, which may have just been made. */
    save: (id: AssessmentId) => setHeld(savedHeld(classId, id, held)),
    /** Changed on another computer: whose questions to go on with. */
    settle: (isMine: boolean) => assessmentId && setHeld(settledHeld(classId, assessmentId, held, isMine)),
    takeOff: () => setHeld(now => ({ ...now, making: null })),
    /** For the next assessment made on the same form. */
    startAgain: () => setHeld(NO_QUIZ),
  };
}

export type Maker = ReturnType<typeof useMaking>;

/** What each part of the card takes: the quiz, and how to change it. */
export interface Made {
  readonly maker: Maker;
  readonly making: Making;
}
