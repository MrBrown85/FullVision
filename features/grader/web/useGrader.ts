import type { Ref, ReactNode } from 'react';
import { useEffect, useEffectEvent, useImperativeHandle, useMemo, useState } from 'react';
import { dataVersion } from '../../../data-api/changes.ts';
import type { ClassId, RowId, StudentId } from '../../../data-api/ids.ts';
import type { Undone } from '../../../data-api/undo.ts';
import { beginUndo, canUndoSince, redoSince, undoChange, undoSince } from '../../../data-api/undo.ts';
import { lookForHandIns } from '../../../data-api/studentWork.ts';
import { useDoor, useRest } from '../../../data-api/useDoor.ts';
import { lookForQuizzes } from '../../../data-api/waiting.ts';
import type { Cell } from '../../../data-api/marks.ts';
import type { GraderTold } from '../model/act.ts';
import { cellNow, notSaved, shownAfter } from '../model/act.ts';
import type { GraderShown } from '../model/grader.ts';
import { readGrader } from '../model/grader.ts';
import { rowCellNow } from '../model/members.ts';
import type { GraderPlace } from '../model/queue.ts';
import { joinedGroup, openOn } from '../model/queue.ts';
import { useRecording } from './audio/useRecording.ts';
import { useAnswers } from './ReflectionCard.tsx';
import { useReturning } from './useReturning.ts';
import type { UndoOne } from './useTold.ts';
import { useSteps } from './useSteps.ts';
import { useTyped } from './useTyped.ts';
import { useSeparating } from './useSeparating.ts';
import { useUnsubmit } from './useUnsubmit.ts';

/** The page as it stands, read again at each change to the data. */
function useShown(place: GraderPlace): GraderShown | null {
  // React's compiler would leave `version` out, because nothing below reads it, and never read again.
  'use no memo';
  const version = useDoor(dataVersion);
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `version` says when to read again
  return useMemo(() => readGrader(place), [version, place]);
}

/** Says whose cell it comes back to, and once its assessment, its student or its group is gone, does what `gone` does. */
function useEnds(shown: GraderShown | null, onStudent: GraderProps['onStudent'], gone: () => void): void {
  const endsOn = shown?.endsOn;
  const tellWho = useEffectEvent(onStudent);
  useEffect(() => {
    if (endsOn) tellWho(endsOn);
  }, [endsOn]);
  const isGone = shown === null;
  const onGone = useEffectEvent(gone);
  useEffect(() => {
    if (isGone) onGone();
  }, [isGone]);
}

export interface GraderProps {
  /** Who it opens on, and who comes before and after. */
  readonly place: GraderPlace;
  /** What was pressed, to grow from. Null for none. */
  readonly from: DOMRect | null;
  /** Opens the print box over it, on this student. */
  readonly onPrint: (cell: Cell) => void;
  /** Over the grading of a quiz: how its answers stand, which leads to this student's. */
  readonly quizLine: (cell: Cell) => ReactNode;
  /** Opens the rubric's editor over it. */
  readonly onEditRubric: (cell: Cell) => void;
  readonly tell: (told: GraderTold | null) => void;
  /** For Undo on the message, which the page draws. */
  readonly ref: Ref<UndoOne>;
  /** Whose cell it comes back to if it closes now. */
  readonly onStudent: (studentId: StudentId) => void;
  readonly onClose: () => void;
}

/** Whose grade is open, and going from one to another. */
function usePlace(asked: GraderPlace) {
  const [place, setPlace] = useState(() => openOn(asked, asked.studentId));
  const shown = useShown(place);
  // Show has run out, and stays on All when another grade waits.
  const show = shown?.show?.on;
  if (show && place.show && show !== place.show) setPlace({ ...place, show });
  return {
    place,
    shown,
    open: (to: StudentId, who = place.show) => setPlace(openOn(who ? { ...place, show: who } : place, to)),
    /** Another member's own work, beside the same grade. */
    openWork: (studentId: StudentId) => setPlace({ ...place, studentId }),
    /** Another piece of the run. */
    openPiece: setPlace,
    /** The first try's work, or the new one's. */
    showFirst: (isFirst: boolean) => setPlace({ ...place, isFirst }),
  };
}

/** Asks for the class's newest hand-ins and quizzes, which don't come with the class. */
function useNewest(classId: ClassId): void {
  // Once: it says at once that the class's work is on its way, and asking at each rest would never end.
  useEffect(() => lookForHandIns(classId), [classId]);
  // Again as things arrive: with the class still on its way, there is no quiz to ask about.
  const rest = useRest();
  useEffect(() => lookForQuizzes(classId), [classId, rest]);
}

type GoTo = (to: StudentId | null) => void;

/** ⌘Z and ⇧⌘Z, and Undo on a message. They reach only what was done since it opened: a change behind it would go unseen. */
function useUndo(place: GraderPlace, goTo: GoTo, { tell, ref }: Pick<GraderProps, 'tell' | 'ref'>) {
  const [since] = useState(beginUndo);
  /** Shows whose grade an undo has put back. */
  const showUndone = (undone: Undone | null) => {
    if (!undone) return;
    tell(null);
    const to = shownAfter(place, undone);
    if (to) goTo(to);
  };
  useImperativeHandle(ref, () => change => showUndone(undoChange(change)));
  return {
    hasMarked: () => canUndoSince(place.classId, since),
    undo: () => showUndone(undoSince(place.classId, since)),
    redo: () => showUndone(redoSince(place.classId, since)),
  };
}

type Act = (cell: Cell, text: string) => GraderTold | null;

/** A box's save, to the grade the page is on by the time it is left. */
const savesOn = (place: GraderPlace) => ({
  saveTo: (act: Act) => (text: string) => {
    const cell = cellNow(place);
    return cell ? act(cell, text) : notSaved();
  },
  /** On a row: the group's box, or one student's on their own line. */
  saveRow: (rowId: RowId, memberId: StudentId | null, act: Act) => (text: string) => {
    const cell = rowCellNow(place, rowId, memberId);
    return cell ? act(cell, text) : notSaved();
  },
});

/** Another box over the Grader. What is being typed is saved first, so it is there. */
const opensOver = (leave: () => void, shown: GraderShown | null, open: (cell: Cell) => void) => () => {
  leave();
  if (shown) open(shown.cell);
};

/** With nothing done yet it goes on to the student's group. After that it closes, or what was meant for one would be
    everyone's. */
function goOnOrClose(place: GraderPlace, isBegun: boolean, goOn: (to: GraderPlace) => void, close: () => void): void {
  const group = isBegun ? null : joinedGroup(place);
  if (group) goOn(group);
  else close();
}

/** Whose grade is open, what is being typed, and the ways on from it. */
export function useGrader(props: GraderProps) {
  const { tell, onClose } = props;
  const { place, shown, open, openPiece, openWork, showFirst } = usePlace(props.place);
  const typed = useTyped(tell);
  useNewest(place.classId);
  const goTo = (to: StudentId | null, who = place.show) => {
    typed.leave();
    if (to) open(to, who);
  };
  const { leave } = typed;
  const { goStep, ...run } = useSteps({ place, leave, open, openPiece });
  const { question, ...returning } = useReturning({ place, leave, goStep, tell });
  const unsubmitting = useUnsubmit();
  const { question: asksApart, ...taking } = useSeparating({ place, title: shown?.bar.title ?? '', leave, open, tell });
  const recording = useRecording(place, shown, tell);
  const answers = useAnswers();
  const { hasMarked, ...undoing } = useUndo(place, goTo, props);
  const close = () => {
    leave();
    onClose();
  };
  useEnds(shown, props.onStudent, () => goOnOrClose(place, typed.isTyped || hasMarked(), openPiece, close));
  return {
    place,
    shown,
    typed,
    question: question ?? unsubmitting.question ?? asksApart,
    ...savesOn(place),
    tell,
    goTo,
    goStep,
    ...run,
    showWork: (studentId: StudentId) => {
      typed.leave();
      openWork(studentId);
    },
    showFirst,
    ...recording,
    answers,
    ...returning,
    onUnsubmit: unsubmitting.onUnsubmit,
    openPrint: opensOver(leave, shown, props.onPrint),
    quizLine: props.quizLine,
    editRubric: opensOver(leave, shown, props.onEditRubric),
    close,
    ...undoing,
    ...taking,
  };
}

export type Grading = ReturnType<typeof useGrader>;
