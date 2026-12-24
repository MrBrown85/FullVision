import { useEffect } from 'react';
import { deleteForGood, readDeletedObservation, undoDelete } from '../data-api/deletedObservation.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { LABELS } from '../features/observations/model/labels.ts';
import { UndoMessage } from '../ui/UndoMessage.tsx';

/** Offers Undo for an observation just deleted, on whichever page the teacher goes to. It is deleted for good when this
    goes, or the tab is closed. */
export function DeletedNote() {
  const deleted = useDoor(readDeletedObservation);
  useEffect(() => {
    window.addEventListener('pagehide', deleteForGood);
    return () => window.removeEventListener('pagehide', deleteForGood);
  }, []);
  return (
    deleted && (
      <UndoMessage
        key={`${deleted.studentId}|${deleted.id}`}
        words={LABELS.deleted}
        lasts={6000}
        onUndo={undoDelete}
        onGone={deleteForGood}
      />
    )
  );
}
