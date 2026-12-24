import { openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { Bulletins } from '../features/bulletins/web/Bulletins.tsx';
import { todayAt } from './pages.ts';
import { useTitle } from './useTitle.ts';

/** The Bulletins of the open class. Another class starts it afresh. */
export function BulletinsPage() {
  const classId = useDoor(openClassId);
  useTitle('FullVision — Bulletins');
  return (
    classId && (
      <Bulletins
        key={classId}
        classId={classId}
        todayAt={(path, asks) => todayAt(path, { course: classId, ...asks })}
      />
    )
  );
}
