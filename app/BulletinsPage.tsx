import type { ClassId } from '../data-api/ids.ts';
import { openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import type { Ways } from '../features/bulletins/web/Bulletins.tsx';
import { Bulletins } from '../features/bulletins/web/Bulletins.tsx';
import { CLASS_SETTINGS_PAGE, todayAt } from './pages.ts';
import { useAskedOnce } from './useAskedOnce.ts';
import { useTitle } from './useTitle.ts';

const waysFrom = (course: ClassId): Ways => ({
  settings: `${CLASS_SETTINGS_PAGE}?${new URLSearchParams({ manage: 'student-page', class: course })}`,
  assessment: open => `/assignments?${new URLSearchParams({ course, open })}`,
  today: todayAt('/bulletins', { course }),
});

/** The Bulletins of the open class. Another class starts it afresh. */
export function BulletinsPage() {
  const classId = useDoor(openClassId);
  const { isOpening, asks } = useAskedOnce('/bulletins');
  useTitle('FullVision — Bulletins');
  if (isOpening) return null;
  return classId && <Bulletins key={classId} classId={classId} ways={waysFrom(classId)} asks={asks} />;
}
