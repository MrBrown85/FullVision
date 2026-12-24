import type { Ref } from 'react';
import { useEffect, useEffectEvent, useImperativeHandle, useMemo, useState } from 'react';
import { dataVersion } from '../../../data-api/changes.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Undone } from '../../../data-api/undo.ts';
import { beginUndo, redoSince, undoChange, undoSince } from '../../../data-api/undo.ts';
import { lookForHandIns } from '../../../data-api/studentWork.ts';
import { useDoor, useRest } from '../../../data-api/useDoor.ts';
import { lookForQuizzes } from '../../../data-api/waiting.ts';
import type { Cell } from '../../../data-api/marks.ts';
import type { GraderTold } from '../model/act.ts';
import { cellNow, notSaved, shownAfter } from '../model/act.ts';
import type { GraderShown } from '../model/grader.ts';
import { readGrader } from '../model/grader.ts';
import type { GraderPlace } from '../model/queue.ts';
import { openOn } from '../model/queue.ts';
import { useReturning } from './useReturning.ts';
import type { UndoOne } from './useTold.ts';
import { useTyped } from './useTyped.ts';

/** The page as it stands, read again at each change to the data. */
function useShown(place: GraderPlace): GraderShown | null {
  // React's compiler would leave `version` out, because nothing below reads it, and never read again.
  'use no memo';
  const version = useDoor(dataVersion);
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `version` says when to read again
  return useMemo(() => readGrader(place), [version, place]);
}

/** Says whose cell it comes back to, and closes once its assessment, its student or its group is gone. */
function useEnds(shown: GraderShown | null, onStudent: GraderProps['onStudent'], close: () => void): void {
  const endsOn = shown?.endsOn;
  const tellWho = useEffectEvent(onStudent);
  useEffect(() => {
    if (endsOn) tellWho(endsOn);
  }, [endsOn]);
  const isGone = shown === null;
  const closeGone = useEffectEvent(close);
  useEffect(() => {
    if (isGone) closeGone();
  }, [isGone]);
}

export interface GraderProps {
  /** Who it opens on, and who comes before and after. */
  readonly place: GraderPlace;
  /** What was pressed, to grow from. Null for none. */
  readonly from: DOMRect | null;
  readonly tell: (told: GraderTold | null) => void;
  /** For Undo on the message, which the page draws. */
  readonly ref: Ref<UndoOne>;
  /** Whose cell it comes back to if it closes now. */
  readonly onStudent: (studentId: StudentId) => void;
  readonly onClose: () => void;
}

/** Whose grade is open, what is being typed, and the ways on from it. */
export function useGrader({ place: opened, tell, ref, onStudent, onClose }: GraderProps) {
  const [place, setPlace] = useState(() => openOn(opened, opened.studentId));
  const shown = useShown(place);
  // ⌘Z and ⇧⌘Z reach only what was done since it opened: a change behind it would go unseen.
  const [since] = useState(beginUndo);
  const typed = useTyped(tell);
  // Once: it says at once that the class's work is on its way, and asking at each rest would never end.
  useEffect(() => lookForHandIns(opened.classId), [opened.classId]);
  // Again as things arrive: with the class still on its way, there is no quiz to ask about.
  const rest = useRest();
  useEffect(() => lookForQuizzes(opened.classId), [opened.classId, rest]);

  // Show has run out, and stays on All when another grade waits.
  const show = shown?.show?.on;
  if (show && place.show && show !== place.show) setPlace({ ...place, show });

  const open = (to: StudentId, who = place.show) => setPlace(openOn(who ? { ...place, show: who } : place, to));
  const goTo = (to: StudentId | null, who = place.show) => {
    typed.leave();
    if (to) open(to, who);
  };
  const { question, onReturn } = useReturning({ place, leave: typed.leave, open, tell });
  const close = () => {
    typed.leave();
    onClose();
  };
  /** Shows whose grade an undo has put back. */
  const showUndone = (undone: Undone | null) => {
    if (!undone) return;
    tell(null);
    const to = shownAfter(place, undone);
    if (to) goTo(to);
  };
  /** A box's save, to the grade the page is on by the time it is left. */
  const saveTo = (act: (cell: Cell, text: string) => GraderTold | null) => (text: string) => {
    const cell = cellNow(place);
    return cell ? act(cell, text) : notSaved();
  };
  useImperativeHandle(ref, () => change => showUndone(undoChange(change)));
  const undo = () => showUndone(undoSince(opened.classId, since));
  const redo = () => showUndone(redoSince(opened.classId, since));
  useEnds(shown, onStudent, close);
  return { place, shown, typed, question, saveTo, tell, goTo, onReturn, close, undo, redo };
}

export type Grading = ReturnType<typeof useGrader>;
