import { useLocation, useNavigate } from '@tanstack/react-router';
import { use, useEffect } from 'react';
import { firstIdOf } from '../data-api/classes.ts';
import type { ClassId } from '../data-api/ids.ts';
import { toClassId } from '../data-api/ids.ts';
import { openClass, openClassId } from '../data-api/open.ts';
import { readStudents } from '../data-api/students.ts';
import { readGradingRun } from '../data-api/work.ts';
import type { Ways } from '../features/dashboard/web/Dashboard.tsx';
import { Dashboard } from '../features/dashboard/web/Dashboard.tsx';
import { useTold } from '../features/grader/web/useTold.ts';
import { Opening } from './Opening.tsx';
import { CLASS_SETTINGS_PAGE, todayAt } from './pages.ts';
import { ListOpen } from './useRosterPanel.ts';
import { useGrading } from './useGrading.tsx';
import { ShownClass } from './useShownClass.ts';
import { useTitle } from './useTitle.ts';

/** The Dashboard of the open class. */
export function DashboardPage() {
  const classId = use(ShownClass);
  const isAsked = useAddress();
  useTitle('FullVision — Dashboard');
  if (isAsked) return <Opening />;
  return classId && <ClassDashboard key={firstIdOf(classId)} classId={classId} />;
}

/** Opens the class the address names, then takes it off. True until that is done. */
function useAddress(): boolean {
  // On the way to another page the address is already that page's.
  const asked = useLocation({ select: ({ pathname, searchStr }) => (pathname === '/dashboard' ? searchStr : '') });
  const course = new URLSearchParams(asked).get('course');
  const navigate = useNavigate();
  useEffect(() => {
    if (!course) return;
    const opening = course === openClassId() ? Promise.resolve(true) : openClass(toClassId(course));
    const here = location.href;
    opening
      .catch(reportError)
      // Not once another page is open: that address is its own.
      .then(() => (location.href === here ? navigate({ to: '/dashboard', search: {}, replace: true }) : undefined))
      .catch(reportError);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- the class it opens is no reason to ask again
  }, [course]);
  return course !== null;
}

const waysFrom = (course: ClassId): Ways => ({
  gradebook: '/gradebook',
  narrowedTo: (students, assessments) =>
    `/gradebook?${new URLSearchParams({ course, students: students.join(), assessments: assessments.join() })}`,
  toGrade: todayAt('/assignments', { course, show: 'tograde' }),
  settings: `${CLASS_SETTINGS_PAGE}?${new URLSearchParams({ manage: 'details', class: course })}`,
  addStudents: todayAt('/dashboard', { course, manage: 'students' }),
  today: todayAt('/dashboard', { course }),
});

/** The Dashboard, with the Grader over it. */
function ClassDashboard({ classId }: { readonly classId: ClassId }) {
  const { box, grade } = useGrading(classId, useTold());
  return (
    <>
      <Dashboard
        classId={classId}
        hasPicker={!use(ListOpen)}
        ways={waysFrom(classId)}
        onGrade={({ assessmentId, studentIds }, card) => {
          const byId = new Map(readStudents(classId, 'lastName').map(student => [student.id, student]));
          grade({
            assessmentId,
            students: studentIds.flatMap(id => byId.get(id) ?? []),
            row: 0,
            run: { pieces: readGradingRun(classId, assessmentId), show: 'toGrade' },
            from: card.getBoundingClientRect(),
            onClosed: () => card.focus({ preventScroll: true }),
          });
        }}
      />
      {box}
    </>
  );
}
