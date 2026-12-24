import { useEffect, useState } from 'react';
import { askForSentWork, keepFolderClosed } from '../../../data-api/classAssignments.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { isLocked } from '../../../data-api/open.ts';
import { isOffline } from '../../../data-api/saving.ts';
import { useDoor, useRest } from '../../../data-api/useDoor.ts';
import type { WorkFolder } from '../model/list.ts';
import { NOTHING_ASKED, pressCard, pressFolder, readWorkList } from '../model/list.ts';

/** The class's list. The cards opened start closed again when the page is left; a folder closed stays closed. */
export function useList(classId: ClassId) {
  const [asked, setAsked] = useState(NOTHING_ASKED);
  const isWaiting = useDoor(isLocked);
  const isAway = useDoor(isOffline);
  const rest = useRest();
  // Again once the page is unlocked, when the internet is back, and each time the class comes to rest after a change: its
  // assessments may only have come then. The data layer keeps its own wait between reads.
  useEffect(() => {
    (window as { __why?: string[] }).__why?.push(
      `${String(Date.now())} effect ${JSON.stringify([isWaiting, isAway, rest])}`,
    );
    if (!isWaiting && !isAway) askForSentWork(classId).catch(reportError);
  }, [classId, isWaiting, isAway, rest]);
  return {
    list: useDoor(() => readWorkList(classId, asked)),
    onCard: (id: AssessmentId) => setAsked(was => pressCard(was, id)),
    onFolder: (folder: WorkFolder) => {
      setAsked(was => pressFolder(was, folder));
      keepFolderClosed(classId, folder.key, folder.isOpen);
    },
  };
}
