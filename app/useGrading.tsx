import { useLocation, useNavigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { ClassId, StudentId } from '../data-api/ids.ts';
import { undoChange } from '../data-api/undo.ts';
import type { Grade } from '../features/class-results/web/ClassResults.tsx';
import type { OnGrade } from '../features/gradebook/web/gridContext.ts';
import type { GraderPlace } from '../features/grader/model/queue.ts';
import { Grader } from '../features/grader/web/Grader.tsx';
import { ToldMessage } from '../features/grader/web/ToldMessage.tsx';
import { useTold } from '../features/grader/web/useTold.ts';

declare module '@tanstack/react-router' {
  interface HistoryState {
    isGrading?: true;
  }
}

/** The Grader, over a page. It is a step of its own in the browser's history, so Back closes it. A reload closes it too:
    history would know who it opened on, and not who it had gone on to. */
export function useGrading(classId: ClassId): { readonly box: ReactNode; readonly grade: OnGrade } {
  const [opened, setOpened] = useState<{ readonly place: GraderPlace; readonly from: DOMRect | null } | null>(null);
  const isGrading = useLocation({ select: ({ state }) => state.isGrading });
  const navigate = useNavigate();
  const telling = useTold();
  /** Who it is on now, and who to tell when it closes. */
  const ends = useRef<{ studentId: StudentId; onClosed: (studentId: StudentId) => void }>(null);
  const isClosing = useRef(false);
  const isOpen = opened !== null && isGrading;
  useEffect(() => {
    if (!isOpen) return undefined;
    return () => {
      setOpened(null);
      ends.current?.onClosed(ends.current.studentId);
    };
  }, [isOpen]);
  const grade: OnGrade = ({ studentId, assessmentId, order, from, onClosed }) => {
    ends.current = { studentId, onClosed };
    isClosing.current = false;
    setOpened({ place: { classId, assessmentId, studentId, order, byGroup: false }, from });
    navigate({
      to: '.',
      search: true,
      hash: true,
      state: old => ({ ...old, isGrading: true as const }),
      resetScroll: false,
    }).catch(reportError);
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
    <Grader {...opened} telling={telling} onStudent={step} onClose={close} />
  ) : (
    <ToldMessage telling={telling} onUndo={undoChange} />
  );
  return { box, grade };
}

/** Opens it on the first of a list, for a button that is about them all. */
export const gradeFrom =
  (grade: OnGrade): Grade =>
  (students, assessmentId, opener) => {
    const order = students.map(({ id }) => id);
    const [studentId] = order;
    if (!studentId) return;
    const from = opener.getBoundingClientRect();
    grade({ studentId, assessmentId, order, from, onClosed: () => opener.focus({ preventScroll: true }) });
  };
