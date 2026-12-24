import { useEffect, useEffectEvent, useState } from 'react';
import type { AssessmentId, ClassId } from '../../../../data-api/ids.ts';
import type { MadeQuestion, MadeQuiz } from '../../../../data-api/quizMade.ts';
import { newQuestion, newQuiz } from '../../../../data-api/quizMade.ts';
import type { OpenedQuiz } from '../../../../data-api/quizMaking.ts';
import {
  forgetUnsentQuiz,
  lookForMaking,
  mayMakeQuiz,
  newerQuiz,
  openQuiz,
  quizBar,
  saveMadeQuiz,
} from '../../../../data-api/quizMaking.ts';
import { describePicture, loadDescriptions, pictureDescription } from '../../../../data-api/quizPictures.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import { thinnest } from '../../model/kinds.ts';
import { LABELS } from '../../model/labels.ts';
import type { Making } from '../../model/making.ts';
import { isFinished, makingOf, tried } from '../../model/making.ts';
import type { MadeOn } from '../../model/problems.ts';

/** What the assessment's form says, for the quiz on it. */
export type FormSays = Omit<MadeOn, 'answered'>;

const NOTHING_SAVED: OpenedQuiz = {
  quiz: null,
  isSaved: false,
  savedAt: null,
  answered: [],
  sent: 0,
  shownOn: '',
  said: '',
  isStale: false,
  theirs: null,
  theirsAt: null,
};

const BARS = {
  none: '',
  scores: 'This assessment already has scores, so a quiz cannot be added to it. Make a new assessment for the quiz.',
  work: 'This assessment already has students’ work, so a quiz cannot be added to it. Make a new assessment for the quiz.',
  unknown: 'This class’s scores are still loading. Save again in a moment.',
} as const;

const describe = (classId: ClassId, question: MadeQuestion): MadeQuestion => {
  const { picture } = question;
  if (!picture || picture.description !== null) return question;
  return { ...question, picture: { ...picture, description: pictureDescription(classId, picture.id) } };
};
const described = (classId: ClassId, quiz: MadeQuiz): MadeQuiz => ({
  ...quiz,
  questions: quiz.questions.map(question => describe(classId, question)),
});

/** Reads the saved quiz, once. Null while it is on its way. A quiz that can't be read isn't shown, and is left alone. */
function useOpened(classId: ClassId, assessmentId: AssessmentId | null) {
  const [opened, setOpened] = useState<OpenedQuiz | null>(assessmentId ? null : NOTHING_SAVED);
  const [making, setMaking] = useState<Making | null>(null);
  const [base, setBase] = useState<MadeQuiz | null>(null);
  const show = useEffectEvent((found: OpenedQuiz | null) => {
    setOpened(found ?? NOTHING_SAVED);
    const theirs = found?.theirs && described(classId, found.theirs);
    setBase(theirs ?? null);
    setMaking(
      found?.quiz ? makingOf(found.quiz === found.theirs && theirs ? theirs : described(classId, found.quiz)) : null,
    );
  });
  useEffect(() => {
    let isCurrent = true;
    const read = async () => {
      await lookForMaking(classId);
      if (!assessmentId) return;
      const found = await openQuiz(classId, assessmentId);
      if (found?.quiz?.questions.some(({ picture }) => picture)) await loadDescriptions(classId, assessmentId);
      if (isCurrent) show(found);
    };
    read().catch(reportError);
    return () => {
      isCurrent = false;
    };
  }, [classId, assessmentId]);
  return { opened, setOpened, making, setMaking, base, setBase };
}

type Kept = ReturnType<typeof useOpened>;

/** What a save does, and the teacher's pick between two versions. */
function savesOf(classId: ClassId, assessmentId: AssessmentId | null, kept: Kept, isChanged: boolean) {
  const { opened, setOpened, making, setMaking, setBase } = kept;
  /** Saves the quiz after its assessment, which may have just been made. */
  const save = (id: AssessmentId) => {
    if (!opened || !isChanged) return;
    if (!making) {
      if (opened.isSaved) saveMadeQuiz(classId, id, null, opened.savedAt);
      return;
    }
    for (const { picture } of making.quiz.questions) {
      if (picture && picture.description !== null) describePicture(classId, picture.id, picture.description);
    }
    const savedAt = saveMadeQuiz(classId, id, making.quiz, opened.savedAt);
    setOpened({ ...opened, isSaved: true, savedAt, said: '' });
    setBase(making.quiz);
  };

  /** Changed on another computer: the teacher's questions go over the others at the next save, or theirs take their
      place. */
  const settle = (isMine: boolean) => {
    if (!opened?.isStale || !assessmentId) return;
    forgetUnsentQuiz(classId, assessmentId);
    const { theirs, theirsAt } = opened;
    setOpened({ ...opened, isStale: false, said: '', savedAt: theirsAt, isSaved: theirs !== null });
    if (isMine) return;
    setBase(theirs && described(classId, theirs));
    setMaking(theirs && makingOf(described(classId, theirs)));
  };

  return { save, settle };
}

/** Whether the assessment may be saved with the quiz as it stands. If not, what is wrong is on screen. */
function mayBeSavedNow(
  kept: Kept,
  on: MadeOn,
  assessmentId: AssessmentId | null,
  say: (words: string) => void,
): boolean {
  const { opened, setOpened, making, setMaking } = kept;
  const { classId } = on;
  if (!opened) return false; // its questions are still being read
  const newer = assessmentId && !opened.isStale ? newerQuiz(classId, assessmentId, opened) : null;
  if (newer) setOpened(newer);
  if (newer || opened.isStale) return false;
  if (!making) return true;
  const bar = opened.isSaved ? 'none' : quizBar(classId, assessmentId);
  say(BARS[bar]);
  if (bar === 'none' && isFinished(making, on)) return true;
  setMaking(now => now && tried(now, on, assessmentId));
  return false;
}

/** The quiz on an assessment's form. `making` is null while the assessment has none. */
export function useMaking(says: FormSays, assessmentId: AssessmentId | null) {
  const { classId } = says;
  const kept = useOpened(classId, assessmentId);
  const { opened, setOpened, making, setMaking, base, setBase } = kept;
  const [note, setNote] = useState('');
  const [started, setStarted] = useState<MadeQuiz | null>(null);
  const isOffered = useDoor(() => mayMakeQuiz(classId));
  const answered = opened?.theirs?.questions.filter(({ id }) => id && opened.answered.includes(id)) ?? [];
  const on: MadeOn = { ...says, answered };
  const isChanged = opened !== null && JSON.stringify(making?.quiz ?? null) !== JSON.stringify(base);
  // A new quiz as it opened is nothing to lose.
  const isTyped = isChanged && JSON.stringify(making?.quiz) !== JSON.stringify(started);
  const update = (change: (now: Making) => Making) => setMaking(now => now && change(now));

  /** New Quiz: one question, open for typing. */
  const start = () => {
    const question = newQuestion('choice', thinnest([], says.competencyIds));
    const quiz = newQuiz(question);
    setStarted(quiz);
    setMaking(makingOf(quiz, question.key));
  };

  const mayBeSaved = () => mayBeSavedNow(kept, on, assessmentId, setNote);
  const said = note || opened?.said || (opened ? '' : LABELS.readingQuiz);
  return {
    on,
    assessmentId,
    opened,
    making,
    isOffered,
    isTyped,
    said,
    update,
    start,
    mayBeSaved,
    ...savesOf(classId, assessmentId, kept, isChanged),
    takeOff: () => setMaking(null),
    /** For the next assessment made on the same form. */
    startAgain: () => {
      setOpened(NOTHING_SAVED);
      setBase(null);
      setMaking(null);
    },
  };
}

export type Maker = ReturnType<typeof useMaking>;

/** What each part of the card takes: the quiz, and how to change it. */
export interface Made {
  readonly maker: Maker;
  readonly making: Making;
}
