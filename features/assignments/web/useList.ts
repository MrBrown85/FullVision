import { useMemo, useState } from 'react';
import {
  keepFolderClosed,
  readAssignments,
  readClosedModules,
  readStudentsHavePage,
} from '../../../data-api/classAssignments.ts';
import { readClassState } from '../../../data-api/classes.ts';
import { readToday } from '../../../data-api/classObservations.ts';
import { readModules } from '../../../data-api/competencies.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { Folder } from '../model/list.ts';
import { listOf, NOTHING_ASKED, pressCard, pressFolder } from '../model/list.ts';

/** The class's list. The cards opened start closed again when the page is left; a folder closed stays closed. */
export function useList(classId: ClassId) {
  const state = useDoor(() => readClassState(classId));
  const assignments = useDoor(() => readAssignments(classId));
  const modules = useDoor(() => readModules(classId));
  const closed = useDoor(() => readClosedModules(classId));
  const today = useDoor(() => readToday(classId));
  const studentsHavePage = useDoor(() => readStudentsHavePage(classId));
  const [asked, setAsked] = useState(NOTHING_ASKED);
  const list = useMemo(
    () => listOf({ state, assignments, modules, closed, today, studentsHavePage }, asked),
    [state, assignments, modules, closed, today, studentsHavePage, asked],
  );
  return {
    list,
    /** Known to have none: the page offers to make the first. */
    hasNone: state === 'here' && !assignments.length,
    mayMakeQuiz: studentsHavePage,
    onCard: (id: AssessmentId) => setAsked(was => pressCard(was, id)),
    onFolder: (folder: Folder) => {
      setAsked(was => pressFolder(was, folder));
      keepFolderClosed(classId, folder.key, folder.isOpen);
    },
  };
}
