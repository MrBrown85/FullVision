import { openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { Gradebook } from '../features/gradebook/web/Gradebook.tsx';
import { todayAt } from './pages.ts';
import { useTitle } from './useTitle.ts';

/** The Gradebook of the open class. Another class starts it afresh: its own search, filters and order. */
export function GradebookPage() {
  const classId = useDoor(openClassId);
  useTitle('FullVision — Gradebook');
  return classId && <Gradebook key={classId} classId={classId} todayAt={todayAt} />;
}
