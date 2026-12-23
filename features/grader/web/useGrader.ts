import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import { dataVersion } from '../../../data-api/changes.ts';
import type { ChangeId, StudentId } from '../../../data-api/ids.ts';
import type { Undone } from '../../../data-api/undo.ts';
import { canUndo, undoChange } from '../../../data-api/undo.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { lookForQuizzes } from '../../../data-api/waiting.ts';
import type { GraderTold } from '../model/act.ts';
import type { GraderShown } from '../model/grader.ts';
import { readGrader } from '../model/grader.ts';
import type { GraderPlace } from '../model/queue.ts';
import { useTyped } from './useTyped.ts';

/** The page as it stands, read again at each change to the data. */
function useShown(place: GraderPlace): GraderShown | null {
  // React's compiler would leave `version` out, because nothing below reads it, and never read again.
  'use no memo';
  const version = useDoor(dataVersion);
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `version` says when to read again
  return useMemo(() => readGrader(place), [version, place]);
}

/** What was just done or refused, at the foot, with its Undo for as long as the change stands. */
function useTold() {
  const [last, setLast] = useState<(GraderTold & { readonly at: number }) | null>(null);
  const isOver = useDoor(() => Boolean(last?.change && !canUndo(last.change)));
  const tell = (told: GraderTold | null) => setLast(told && { ...told, at: Date.now() });
  return { told: isOver ? null : last, tell };
}

export interface GraderProps {
  /** Who it opens on, and who comes before and after. */
  readonly place: GraderPlace;
  /** What was pressed, to grow from. Null for none. */
  readonly from: DOMRect | null;
  /** The teacher has gone on to another student. */
  readonly onStudent: (studentId: StudentId) => void;
  readonly onClose: () => void;
}

/** Whose grade is open, what is being typed, and the ways on from it. */
export function useGrader({ place: opened, onStudent, onClose }: GraderProps) {
  const [studentId, setStudentId] = useState(opened.studentId);
  const place = useMemo(() => ({ ...opened, studentId }), [opened, studentId]);
  const shown = useShown(place);
  const { told, tell } = useTold();
  const typed = useTyped(tell);
  useEffect(() => lookForQuizzes(opened.classId), [opened.classId]);

  const goTo = (to: StudentId | null) => {
    typed.leave();
    if (!to) return;
    setStudentId(to);
    onStudent(to);
  };
  const close = () => {
    typed.leave();
    onClose();
  };
  /** Shows whose grade an undo has put back. */
  const showUndone = (undone: Undone | null) => {
    tell(null);
    if (undone?.cell) goTo(undone.cell.studentId);
  };
  const undo = (change: ChangeId) => showUndone(undoChange(change));
  // Its assessment or its student is gone.
  const isGone = shown === null;
  const closeGone = useEffectEvent(close);
  useEffect(() => {
    if (isGone) closeGone();
  }, [isGone]);
  return { shown, typed, told, tell, goTo, close, undo, showUndone };
}

export type Grading = ReturnType<typeof useGrader>;
