import { useState } from 'react';
import type { ChangeId } from '../../../data-api/ids.ts';
import { canUndo } from '../../../data-api/undo.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { GraderTold } from '../model/act.ts';

/** What was just done or refused in the Grader, until its time is up or its change no longer stands. It outlasts the
    Grader: a score typed and refused as it closes is still said. */
export function useTold() {
  const [last, setLast] = useState<{ readonly told: GraderTold; readonly key: number } | null>(null);
  const isOver = useDoor(() => Boolean(last?.told.change && !canUndo(last.told.change)));
  const tell = (told: GraderTold | null) => setLast(was => told && { told, key: (was?.key ?? 0) + 1 });
  return { last: isOver ? null : last, tell, drop: () => setLast(null) };
}

export type Telling = ReturnType<typeof useTold>;
export type UndoOne = (change: ChangeId) => void;
