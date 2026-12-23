import type { Ref } from 'react';
import { useEffect, useEffectEvent, useImperativeHandle, useMemo, useState } from 'react';
import { dataVersion } from '../../../data-api/changes.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Undone } from '../../../data-api/undo.ts';
import { beginUndo, redoSince, undoChange, undoSince } from '../../../data-api/undo.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { lookForHandIns } from '../../../data-api/studentWork.ts';
import { lookForQuizzes } from '../../../data-api/waiting.ts';
import type { Cell } from '../../../data-api/marks.ts';
import type { GraderTold } from '../model/act.ts';
import { cellNow, notSaved, shownAfter } from '../model/act.ts';
import type { GraderShown } from '../model/grader.ts';
import { readGrader } from '../model/grader.ts';
import type { GraderPlace } from '../model/queue.ts';
import { openOn } from '../model/queue.ts';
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
  useEffect(() => {
    lookForQuizzes(opened.classId);
    lookForHandIns(opened.classId);
  }, [opened.classId]);

  const goTo = (to: StudentId | null) => {
    typed.leave();
    if (!to) return;
    setPlace(openOn(place, to));
  };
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
  const endsOn = shown?.endsOn;
  const tellWho = useEffectEvent(onStudent);
  useEffect(() => {
    if (endsOn) tellWho(endsOn);
  }, [endsOn]);
  // Its assessment, its student or its group is gone.
  const isGone = shown === null;
  const closeGone = useEffectEvent(close);
  useEffect(() => {
    if (isGone) closeGone();
  }, [isGone]);
  return { place, shown, typed, saveTo, tell, goTo, close, undo, redo };
}

export type Grading = ReturnType<typeof useGrader>;
