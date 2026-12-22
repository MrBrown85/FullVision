import type { ClassId } from '../data-api/ids.ts';
import { openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { Gradebook } from '../features/gradebook/web/Gradebook.tsx';
import { useAddObservation } from '../features/observations/web/useAddObservation.tsx';
import { todayAt } from './pages.ts';
import { useTitle } from './useTitle.ts';

/** The Gradebook of the open class. Another class starts it afresh: its own search, filters and order. */
export function GradebookPage() {
  const classId = useDoor(openClassId);
  useTitle('FullVision — Gradebook');
  return classId && <ClassGradebook key={classId} classId={classId} />;
}

function ClassGradebook({ classId }: { readonly classId: ClassId }) {
  const { box, observe } = useAddObservation(classId, todayAt('/observations/starters'));
  return (
    <>
      <Gradebook classId={classId} todayAt={todayAt} onObserve={observe} />
      {box}
    </>
  );
}
