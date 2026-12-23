import { openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { Assignments } from '../features/assignments/web/Assignments.tsx';
import { todayAt } from './pages.ts';
import { useTitle } from './useTitle.ts';

/** The Assignments of the open class. Another class starts it afresh, with every card closed again. */
export function AssignmentsPage() {
  const classId = useDoor(openClassId);
  useTitle('FullVision — Assignments');
  return (
    classId && (
      <Assignments
        key={classId}
        classId={classId}
        newPage={todayAt('/assignments', { course: classId, new: '1' })}
        quizPage={todayAt('/assignments', { course: classId })}
        todayPageOf={open => todayAt('/assignments', { course: classId, open })}
      />
    )
  );
}
