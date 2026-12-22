import type { ReactNode } from 'react';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { setFlagged } from '../../../data-api/students.ts';
import { UndoMessage } from '../../../ui/UndoMessage.tsx';
import { flaggedWords } from '../model/note.ts';
import { AddObservation } from './AddObservation.tsx';
import type { About } from './useNote.ts';

interface Asked {
  readonly about: About;
  /** Gives the keyboard back to the page. The menu it was opened from is gone by then. */
  readonly onClosed: () => void;
}

/** Add Observation, for any page: put `box` on the screen, then `observe(about, onClosed)`. */
export function useAddObservation(
  classId: ClassId,
  startersPage: string,
): {
  readonly box: ReactNode;
  readonly observe: (about: About, onClosed: () => void) => void;
} {
  const [asked, setAsked] = useState<Asked | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  /** The students flagged from the box: said once it has closed. */
  const [flagged, setFlaggedNow] = useState<readonly Student[]>([]);
  /** The page can take the keyboard only once the box, or the message, is off the screen. */
  const leave = (off: () => void) => {
    flushSync(off);
    asked?.onClosed();
  };
  const unflag = () => {
    for (const { id } of flagged) setFlagged(classId, id, false);
    leave(() => setFlaggedNow([]));
  };
  const box = (
    <>
      {isOpen && asked && (
        <AddObservation
          classId={classId}
          about={asked.about}
          startersPage={startersPage}
          onFlag={student => {
            setFlagged(classId, student.id, true);
            setFlaggedNow([...flagged, student]);
          }}
          onClose={() => leave(() => setIsOpen(false))}
        />
      )}
      {!isOpen && flagged.length > 0 && (
        <UndoMessage words={flaggedWords(flagged)} onUndo={unflag} onGone={() => setFlaggedNow([])} />
      )}
    </>
  );
  const observe = (about: About, onClosed: () => void) => {
    setFlaggedNow([]);
    setAsked({ about, onClosed });
    setIsOpen(true);
  };
  return { box, observe };
}
