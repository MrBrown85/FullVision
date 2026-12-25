import { useSearch } from '@tanstack/react-router';
import type { ComponentProps } from 'react';
import type { ClassId } from '../data-api/ids.ts';
import { openClassId } from '../data-api/open.ts';
import { useDoor } from '../data-api/useDoor.ts';
import type { Ways } from '../features/bulletins/web/Bulletins.tsx';
import { Bulletins } from '../features/bulletins/web/Bulletins.tsx';
import { settingsAt } from './pages.ts';
import { useAskedOnce } from './useAskedOnce.ts';
import { useLastStudent } from './useLastStudent.ts';
import { useTitle } from './useTitle.ts';

const waysFrom = (course: ClassId): Ways => ({
  settings: settingsAt(course, 'student-page'),
  assessment: open => `/assignments?${new URLSearchParams({ course, open })}`,
});

/** The Bulletins of the open class. Another class starts it afresh. */
export function BulletinsPage() {
  const classId = useDoor(openClassId);
  const { isOpening, asks } = useAskedOnce('/bulletins', useSearch({ from: '/frame/bulletins' }));
  useTitle('FullVision — Bulletins');
  if (isOpening) return null;
  return classId && <ClassBulletins key={classId} classId={classId} asks={asks} />;
}

function ClassBulletins({ classId, asks }: Pick<ComponentProps<typeof Bulletins>, 'classId' | 'asks'>) {
  const student = useLastStudent(classId);
  return <Bulletins classId={classId} ways={waysFrom(classId)} asks={asks} student={student} />;
}
