import { useEffect, useState } from 'react';
import { askForSentWork, keepFolderClosed } from '../../../data-api/classAssignments.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { isOffline } from '../../../data-api/saving.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { WorkFolder } from '../model/list.ts';
import { NOTHING_ASKED, pressCard, pressFolder, readWorkList } from '../model/list.ts';

/** The class's list. The cards opened start closed again when the page is left; a folder closed stays closed. */
export function useList(classId: ClassId) {
  const [asked, setAsked] = useState(NOTHING_ASKED);
  const isAway = useDoor(isOffline);
  // Again once the page is unlocked, when the internet is back, and each time the class comes to rest after a change: its
  // assessments may only have come then. The data layer keeps its own wait between reads.
  useEffect(() => {
    if (!isAway) askForSentWork(classId).catch(reportError);
  }, [classId, isAway]);
  return {
    list: useDoor(() => readWorkList(classId, asked)),
    onCard: (id: AssessmentId) => setAsked(was => pressCard(was, id)),
    onFolder: (folder: WorkFolder) => {
      setAsked(was => pressFolder(was, folder));
      keepFolderClosed(classId, folder.key, folder.isOpen);
    },
  };
}
