import type { ReactNode } from 'react';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import type { ClassId } from '../../../data-api/ids.ts';
import { setFlagged } from '../../../data-api/students.ts';
import { UndoMessage } from '../../../ui/UndoMessage.tsx';
import { AddObservation } from './AddObservation.tsx';
import type { About } from './useNote.ts';

interface Asked extends About {
  /** Gives the keyboard back to the page. The menu it was opened from is gone by then. */
  readonly onClosed: () => void;
}

/** Add Observation, for any page: put `box` on the screen, then `observe(student, assessment, onClosed)`. */
export function useAddObservation(
  classId: ClassId,
  startersPage: string,
): {
  readonly box: ReactNode;
  readonly observe: (student: About['student'], assessment: About['assessment'], onClosed: () => void) => void;
} {
  const [about, setAbout] = useState<Asked | null>(null);
  const [flagged, setFlaggedOne] = useState<Asked | null>(null);
  /** The page can take the keyboard only once the box, or the message, is off the screen. */
  const close = (from: Asked, next: Asked | null = null) => {
    flushSync(() => {
      setAbout(null);
      setFlaggedOne(next);
    });
    from.onClosed();
  };
  const flag = (from: Asked, isOn: boolean) => {
    setFlagged(classId, from.student.id, isOn);
    close(from, isOn ? from : null);
  };
  const box = (
    <>
      {about && (
        <AddObservation
          classId={classId}
          about={about}
          startersPage={startersPage}
          onFlag={() => flag(about, true)}
          onClose={() => close(about, flagged)}
        />
      )}
      {flagged && (
        <UndoMessage
          key={flagged.student.id}
          words={`${flagged.student.shortName} flagged`}
          onUndo={() => flag(flagged, false)}
          onGone={() => setFlaggedOne(null)}
        />
      )}
    </>
  );
  return { box, observe: (student, assessment, onClosed) => setAbout({ student, assessment, onClosed }) };
}
