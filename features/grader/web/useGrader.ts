import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { dataVersion } from '../../../data-api/changes.ts';
import type { ChangeId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Undone } from '../../../data-api/undo.ts';
import { lastChange, redoLast, undoChange, undoLast } from '../../../data-api/undo.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { lookForQuizzes } from '../../../data-api/waiting.ts';
import type { GraderShown } from '../model/grader.ts';
import { readGrader } from '../model/grader.ts';
import type { GraderPlace } from '../model/queue.ts';
import type { Telling } from './useTold.ts';
import { useTyped } from './useTyped.ts';

/** The page as it stands, read again at each change to the data. */
function useShown(place: GraderPlace): GraderShown | null {
  // React's compiler would leave `version` out, because nothing below reads it, and never read again.
  'use no memo';
  const version = useDoor(dataVersion);
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `version` says when to read again
  return useMemo(() => readGrader(place), [version, place]);
}

/** ⌘Z and ⇧⌘Z, for what was done since the Grader opened: a change behind it would go unseen. */
function useUndoKeys(classId: ClassId) {
  const [before] = useState(() => lastChange(classId));
  const undone = useRef(0);
  const undo = (): Undone | null => {
    const cell = lastChange(classId) === before ? null : undoLast(classId);
    if (cell) undone.current += 1;
    return cell;
  };
  const redo = (): Undone | null => {
    const cell = undone.current > 0 ? redoLast(classId) : null;
    if (cell) undone.current -= 1;
    return cell;
  };
  return { undo, redo };
}

export interface GraderProps {
  /** Who it opens on, and who comes before and after. */
  readonly place: GraderPlace;
  /** What was pressed, to grow from. Null for none. */
  readonly from: DOMRect | null;
  readonly telling: Telling;
  /** The teacher has gone on to another student. */
  readonly onStudent: (studentId: StudentId) => void;
  readonly onClose: () => void;
}

/** Whose grade is open, what is being typed, and the ways on from it. */
export function useGrader({ place: opened, telling, onStudent, onClose }: GraderProps) {
  const [studentId, setStudentId] = useState(opened.studentId);
  const place = useMemo(() => ({ ...opened, studentId }), [opened, studentId]);
  const shown = useShown(place);
  const { tell } = telling;
  const keys = useUndoKeys(opened.classId);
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
    if (!undone) return;
    tell(null);
    if (undone.cell) goTo(undone.cell.studentId);
  };
  const undoOne = (change: ChangeId) => showUndone(undoChange(change));
  const undo = () => showUndone(keys.undo());
  const redo = () => showUndone(keys.redo());
  // Its assessment or its student is gone.
  const isGone = shown === null;
  const closeGone = useEffectEvent(close);
  useEffect(() => {
    if (isGone) closeGone();
  }, [isGone]);
  return { shown, typed, telling, tell, goTo, close, undoOne, undo, redo };
}

export type Grading = ReturnType<typeof useGrader>;
