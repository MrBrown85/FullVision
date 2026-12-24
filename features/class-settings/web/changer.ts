import type { ClassId } from '../../../data-api/ids.ts';
import type { PageStudent, StudentChange } from '../../../data-api/pageStudents.ts';
import { changeStudents } from '../../../data-api/pageStudents.ts';
import { backFrom, changedBy, changeSaid } from '../model/studentPage.ts';
import type { Say } from './TabProps.ts';

/** Changes what students see, with one Undo for all of them. Those already so are left out. */
export const changer = (classId: ClassId, say: Say) => (students: readonly PageStudent[], change: StudentChange) => {
  const changed = changedBy(students, change);
  if (!changed.length) return;
  changeStudents(
    classId,
    changed.map(({ id }) => id),
    change,
  );
  say(changeSaid(changed, change), () => {
    for (const back of backFrom(changed, change)) changeStudents(classId, back.ids, back.change);
  });
};
