import type { ClassId } from '../data-api/ids.ts';
import { openClassId } from '../data-api/open.ts';
import { readStudents } from '../data-api/students.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { Observations } from '../features/observations/web/Observations.tsx';
import { useAddObservation } from '../features/observations/web/useAddObservation.tsx';
import { todayAt } from './pages.ts';
import { usePicking } from './usePicked.tsx';
import { useTitle } from './useTitle.ts';

/** The Observations of the open class. Another class starts it afresh: no search, no filter, nobody picked, and every
    private note hidden again. */
export function ObservationsPage() {
  const classId = useDoor(openClassId);
  useTitle('FullVision — Observations');
  return classId && <ClassObservations key={classId} classId={classId} />;
}

function ClassObservations({ classId }: { readonly classId: ClassId }) {
  const { box, observe } = useAddObservation(classId, todayAt('/observations/starters'));
  const [students, setStudents] = usePicking(classId);
  const everyone = useDoor(() => readStudents(classId, 'lastName'));
  /** A new note starts with the students picked in the class list. */
  const picked = everyone.filter(({ id }) => students.includes(id));
  return (
    <>
      <Observations
        classId={classId}
        todayPage={todayAt('/observations', { course: classId })}
        students={students}
        onStudents={setStudents}
        onAdd={opener => observe({ students: picked, assessment: null, canChange: true }, () => opener.focus())}
      />
      {box}
    </>
  );
}
