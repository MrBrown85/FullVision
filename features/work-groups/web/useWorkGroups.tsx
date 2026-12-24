import type { ReactNode } from 'react';
import { useRef, useState } from 'react';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { ChangeGroups } from './ChangeGroups.tsx';
import { GroupsAsking } from './GroupsAsking.tsx';

interface Open {
  readonly what: 'asking' | 'change';
  readonly id: AssessmentId;
  /** The group students made that the teacher came to change, from the list of those asking. */
  readonly team: string | null;
}

export interface WorkGroups {
  readonly box: ReactNode;
  /** `next` has the keyboard as it closes, when the button that opened it has gone. */
  readonly showAsking: (id: AssessmentId, next: Element | null) => void;
  readonly change: (id: AssessmentId) => void;
}

/** Groups Asking and Change Groups, over a page. `first` is the work whose groups asking a link opens. */
export function useWorkGroups(classId: ClassId, first: AssessmentId | null = null): WorkGroups {
  const showing = (id: AssessmentId): Open => ({ what: 'asking', id, team: null });
  const [open, setOpen] = useState<Open | null>(first && showing(first));
  const after = useRef<Element>(null);
  const close = () => {
    setOpen(null);
    // The box gives the keyboard back first, a frame after it closes.
    setTimeout(() => {
      const { current } = after;
      if (document.activeElement === document.body && current instanceof HTMLElement)
        current.focus({ preventScroll: true });
    }, 100);
  };
  const box = open && (
    <>
      {open.what === 'asking' && (
        <GroupsAsking
          classId={classId}
          assessmentId={open.id}
          onChange={team => setOpen({ what: 'change', id: open.id, team })}
          onClose={close}
        />
      )}
      {open.what === 'change' && (
        <ChangeGroups
          classId={classId}
          assessmentId={open.id}
          asked={open.team}
          // Back to the list it was opened from, for any still asking.
          onClose={open.team === null ? close : () => setOpen(showing(open.id))}
        />
      )}
    </>
  );
  return {
    box,
    showAsking: (id, next) => {
      after.current = next;
      setOpen(showing(id));
    },
    change: id => setOpen({ what: 'change', id, team: null }),
  };
}
