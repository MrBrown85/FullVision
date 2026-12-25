import { useLocation, useNavigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { ClassId, StudentId } from '../data-api/ids.ts';
import { undoChange } from '../data-api/undo.ts';
import type { OnGrade } from '../features/gradebook/web/gridContext.ts';
import type { GraderPlace, GradingRun, WhoShown } from '../features/grader/model/queue.ts';
import { ToldMessage } from '../features/grader/web/ToldMessage.tsx';
import type { Telling, UndoOne } from '../features/grader/web/useTold.ts';
import { GraderOver } from './GraderOver.tsx';

declare module '@tanstack/react-router' {
  interface HistoryState {
    isGrading?: true;
  }
}

/** With `run`, › goes on into the Inbox's next stack. `byGroup`: Assignments goes group by group. `show`: what Show is on,
    All when left out. */
type Grade = (
  asked: Parameters<OnGrade>[0] & {
    readonly run?: GradingRun;
    readonly byGroup?: boolean;
    readonly show?: WhoShown;
  },
) => void;

/** The same page, as it is. */
const HERE = { to: '.', search: true, hash: true, resetScroll: false } as const;

/** Null where there is no such row. */
function placeOf(classId: ClassId, asked: Parameters<Grade>[0]): GraderPlace | null {
  const { assessmentId, students, row, run = null, byGroup = false, show = 'all' } = asked;
  const order = students.map(({ id }) => id);
  const studentId = order[row];
  return studentId
    ? { classId, assessmentId, studentId, order, byGroup, opened: null, show: run?.show ?? show, run, isFirst: false }
    : null;
}

/** The Grader, over a page. It is a step of its own in the browser's history, so Back closes it. A reload closes it too:
    history would know who it opened on, and not who it had gone on to. */
export function useGrading(classId: ClassId, telling: Telling): { readonly box: ReactNode; readonly grade: Grade } {
  const [opened, setOpened] = useState<{ readonly place: GraderPlace; readonly from: DOMRect | null } | null>(null);
  const isGrading = useLocation({ select: ({ state }) => state.isGrading });
  const navigate = useNavigate();
  const inside = useRef<UndoOne>(null);
  /** Whose cell it comes back to, and who to tell when it closes. */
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
  const grade: Grade = asked => {
    const { from, onClosed } = asked;
    const place = placeOf(classId, asked);
    // The second click of a double can reach the cell before the Grader is drawn.
    if (!place || opened) return;
    ends.current = { studentId: place.studentId, onClosed };
    isClosing.current = false;
    setOpened({ place, from });
    navigate({ ...HERE, state: old => ({ ...old, isGrading: true as const }) }).catch(reportError);
  };
  const close = () => {
    // Going back takes a moment, and a second press would leave the page.
    if (!isClosing.current) history.back();
    isClosing.current = true;
  };
  const step = (studentId: StudentId) => {
    if (ends.current) ends.current.studentId = studentId;
  };
  const box = (
    <>
      {isOpen && <GraderOver {...opened} ref={inside} tell={telling.tell} onStudent={step} onClose={close} />}
      <ToldMessage telling={telling} onUndo={change => (inside.current ?? undoChange)(change)} />
    </>
  );
  return { box, grade };
}
