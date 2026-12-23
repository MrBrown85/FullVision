import { useState } from 'react';
import { keepFolderClosed } from '../../../data-api/classAssignments.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { WorkFolder } from '../model/list.ts';
import { NOTHING_ASKED, pressCard, pressFolder, readWorkList } from '../model/list.ts';

/** The class's list. The cards opened start closed again when the page is left; a folder closed stays closed. */
export function useList(classId: ClassId) {
  const [asked, setAsked] = useState(NOTHING_ASKED);
  return {
    list: useDoor(() => readWorkList(classId, asked)),
    onCard: (id: AssessmentId) => setAsked(was => pressCard(was, id)),
    onFolder: (folder: WorkFolder) => {
      setAsked(was => pressFolder(was, folder));
      keepFolderClosed(classId, folder.key, folder.isOpen);
    },
  };
}
