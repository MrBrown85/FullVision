import { useNavigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import type { ClassId } from '../data-api/ids.ts';
import type { Student } from '../data-api/students.ts';
import { tabOf } from '../features/class-settings/model/tabs.ts';
import { useTold } from '../features/grader/web/useTold.ts';
import type { Ways } from '../features/student/web/ways.ts';
import { settingsAt, studentAt } from './pages.ts';
import { useNoteCards } from './useNoteCards.tsx';
import { useGrading } from './useGrading.tsx';

/** Where a student's page leads, and what opens over it: the Grader and Add Observation, which `boxes` draws. */
export function useStudentWays(
  classId: ClassId,
  student: Student,
  isWhole: boolean,
): { readonly ways: Ways; readonly boxes: ReactNode } {
  const navigate = useNavigate();
  const notes = useNoteCards(classId, student);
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
    settingsPage: manage => settingsAt(classId, tabOf(manage)),
    grade: (assessmentId, opener, onClosed = back(opener)) =>
      grading.grade({
        assessmentId,
        students: [student],
        row: 0,
        from: opener?.getBoundingClientRect() ?? null,
        onClosed,
      }),
    noteBox: notes.noteBox,
    noteCard: notes.noteCard,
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
        {notes.box}
        {grading.box}
      </>
    ),
  };
}
