import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { WorkPicks, WorkTab } from '../model/work.ts';
import { readWorkTab } from '../model/work.ts';

export const readWorkPicked = (classId: ClassId, studentId: StudentId, picks: WorkPicks): WorkTab =>
  readWorkTab(classId, studentId, picks.competency, picks.category, picks.show, picks.sort);
