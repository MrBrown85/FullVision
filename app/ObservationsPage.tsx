import type { ClassId } from '../data-api/ids.ts';
import { openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { Observations } from '../features/observations/web/Observations.tsx';
import { useAddObservation } from '../features/observations/web/useAddObservation.tsx';
import { todayAt } from './pages.ts';
import { useTitle } from './useTitle.ts';

/** The Observations of the open class. Another class starts it afresh, with every private note hidden again. */
export function ObservationsPage() {
  const classId = useDoor(openClassId);
  useTitle('FullVision — Observations');
  return classId && <ClassObservations key={classId} classId={classId} />;
}

function ClassObservations({ classId }: { readonly classId: ClassId }) {
  const { box, observe } = useAddObservation(classId, todayAt('/observations/starters'));
  return (
    <>
      <Observations
        classId={classId}
        todayPage={todayAt('/observations', { course: classId })}
        onAdd={opener => observe({ students: [], assessment: null, canChange: true }, () => opener.focus())}
      />
      {box}
    </>
  );
}
