import { useNavigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import type { ClassId } from '../data-api/ids.ts';
import type { Student } from '../data-api/students.ts';
import { useTold } from '../features/grader/web/useTold.ts';
import { useAddObservation } from '../features/observations/web/useAddObservation.tsx';
import type { Ways } from '../features/student/web/ways.ts';
import { CLASS_SETTINGS_PAGE, STARTERS_PAGE, studentAt } from './pages.ts';
import { useGrading } from './useGrading.tsx';

/** Where a student's page leads, and what opens over it: the Grader and Add Observation, which `boxes` draws. */
export function useStudentWays(
  classId: ClassId,
  student: Student,
  isWhole: boolean,
): { readonly ways: Ways; readonly boxes: ReactNode } {
  const navigate = useNavigate();
  const { box, observe } = useAddObservation(classId, STARTERS_PAGE);
  const grading = useGrading(classId, useTold());
  const back = (opener: HTMLElement | null) => () => opener?.focus({ preventScroll: true });
  const ways: Ways = {
    classId,
    studentId: student.id,
    shortName: student.shortName,
    isWhole,
    assessmentPage: open =>
      `/assignments?${new URLSearchParams({ course: classId, open, student: student.id }).toString()}`,
    gradebookPage: '/gradebook',
    observationsPage: '/observations',
    settingsPage: manage => `${CLASS_SETTINGS_PAGE}?${new URLSearchParams({ manage, class: classId }).toString()}`,
    grade: (assessmentId, opener, onClosed = back(opener)) =>
      grading.grade({
        assessmentId,
        students: [student],
        row: 0,
        from: opener?.getBoundingClientRect() ?? null,
        onClosed,
      }),
    observe: (mapLineId, opener) => observe({ students: [student], assessment: null, mapLineId }, back(opener)),
    showTab: (tab, ob) =>
      void navigate({
        href: studentAt(classId, student.id, tab) + (ob ? `&ob=${encodeURIComponent(ob)}` : ''),
        replace: true,
      }).catch(reportError),
  };
  return {
    ways,
    boxes: (
      <>
        {box}
        {grading.box}
      </>
    ),
  };
}
