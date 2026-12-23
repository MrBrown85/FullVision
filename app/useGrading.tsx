import { useLocation, useNavigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { ClassId, StudentId } from '../data-api/ids.ts';
import { undoChange } from '../data-api/undo.ts';
import type { OnGrade } from '../features/gradebook/web/gridContext.ts';
import type { GraderPlace } from '../features/grader/model/queue.ts';
import { Grader } from '../features/grader/web/Grader.tsx';
import { ToldMessage } from '../features/grader/web/ToldMessage.tsx';
import { useTold } from '../features/grader/web/useTold.ts';

declare module '@tanstack/react-router' {
  interface HistoryState {
    grading?: GraderPlace | undefined;
  }
}

/** The Grader, over a page. It is a step of its own in the browser's history, so Back closes it. */
export function useGrading(classId: ClassId): { readonly box: ReactNode; readonly grade: OnGrade } {
  const place = useLocation({ select: ({ state }) => state.grading });
  const navigate = useNavigate();
  const [from, setFrom] = useState<DOMRect | null>(null);
  /** Who it is on now, and who to tell when it closes. */
  const ends = useRef<{ studentId: StudentId; onClosed: (studentId: StudentId) => void }>(null);
  const telling = useTold();
  const isClosing = useRef(false);
  const isOpen = place?.classId === classId;
  useEffect(() => {
    isClosing.current = false;
    if (isOpen) return;
    ends.current?.onClosed(ends.current.studentId);
    ends.current = null;
  }, [isOpen]);
  const grade: OnGrade = ({ studentId, assessmentId, order, from: cell, onClosed }) => {
    ends.current = { studentId, onClosed };
    setFrom(cell);
    const grading = { classId, assessmentId, studentId, order, byGroup: false };
    navigate({ to: '.', search: true, hash: true, state: old => ({ ...old, grading }), resetScroll: false }).catch(
      reportError,
    );
  };
  const close = () => {
    // Going back takes a moment, and a second press would leave the page.
    if (!isClosing.current) history.back();
    isClosing.current = true;
  };
  const step = (studentId: StudentId) => {
    if (ends.current) ends.current.studentId = studentId;
  };
  const box = isOpen ? (
    <Grader place={place} from={from} telling={telling} onStudent={step} onClose={close} />
  ) : (
    <ToldMessage telling={telling} onUndo={undoChange} />
  );
  return { box, grade };
}
