import { useEffect, useState } from 'react';
import { askForSentWork, keepFolderClosed } from '../../../data-api/classAssignments.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { lookForAsking } from '../../../data-api/groupsAsking.ts';
import { isLocked } from '../../../data-api/open.ts';
import { isOffline } from '../../../data-api/saving.ts';
import { classTakesWork } from '../../../data-api/showLists.ts';
import { useDoor, useRest } from '../../../data-api/useDoor.ts';
import type { WorkShow, WorkAsked } from '../model/asked.ts';
import { NOTHING_ASKED, openCard, opensFolders, pickStudent, pressFolder, pressShow } from '../model/asked.ts';
import type { WorkFolder } from '../model/list.ts';
import { matching, readListed, readWorkList } from '../model/list.ts';
import { keepListed } from '../model/show.ts';

/** What a link to the page asks for as it opens. */
export interface Asks {
  readonly open: AssessmentId | null;
  readonly show: WorkShow | null;
}

function begun({ open, show }: Asks): WorkAsked {
  const shown = show ? pressShow(NOTHING_ASKED, show) : NOTHING_ASKED;
  return open ? openCard(shown, open) : shown;
}

/** The class's list, and what the teacher has asked of it. All but the folders closed is let go when the page is left,
    unless it is for an assessment's form: `kept` is how it stood then. */
export function useAssignments(classId: ClassId, asks: Asks, student: StudentId | null, kept: WorkAsked | null) {
  const [held, setAsked] = useState(() => kept ?? begun(asks));
  // Who is picked is the class list's to say.
  const asked = pickStudent(held, student);
  const isWaiting = useDoor(isLocked);
  const isAway = useDoor(isOffline);
  const rest = useRest();
  // Again once the page is unlocked, when the internet is back, and each time the class comes to rest after a change: its
  // assessments may only have come then. The data layer keeps its own wait between reads.
  useEffect(() => {
    if (!isWaiting && !isAway) askForSentWork(classId).catch(reportError);
  }, [classId, isWaiting, isAway, rest]);
  useEffect(() => {
    if (!isWaiting && !isAway) lookForAsking(classId).catch(reportError);
  }, [classId, isWaiting, isAway]);
  const list = useDoor(() => readWorkList(classId, asked));
  const takesWork = useDoor(() => classTakesWork(classId));
  // What Show has listed stays until it changes, so a card graded never leaves mid-task.
  const listed = asked.show === 'all' || !takesWork ? asked : heldBy(classId, asked);
  if (listed !== held) setAsked(listed);
  return {
    asked: listed,
    list,
    change: (to: (was: WorkAsked) => WorkAsked) => setAsked(to),
    onFolder: (folder: WorkFolder) => {
      setAsked(was => pressFolder(was, folder));
      if (!opensFolders(asked)) keepFolderClosed(classId, folder.key, folder.isOpen);
    },
  };
}

function heldBy(classId: ClassId, asked: WorkAsked): WorkAsked {
  const { assignments, lists } = readListed(classId, asked.student);
  return keepListed(matching(assignments, asked), lists, asked);
}
