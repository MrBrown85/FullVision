import { useSearch } from '@tanstack/react-router';
import { createContext, use, useState } from 'react';
import type { ClassId, StudentId } from '../data-api/ids.ts';
import { studentIdNow } from '../data-api/ids.ts';
import { openClassId } from '../data-api/open.ts';
import { readStudents } from '../data-api/students.ts';
import { useDoor } from '../data-api/useDoor.ts';
import { STUDENT_PAGE } from './pages.ts';

interface Last {
  readonly classId: ClassId;
  readonly id: StudentId;
}

/** The student whose page was open last, for the frame to keep while the teacher goes from page to page. */
export function useKeptStudent(): Last | null {
  const { course, id } = useSearch({ from: `/frame${STUDENT_PAGE}`, shouldThrow: false }) ?? {};
  const open = useDoor(openClassId);
  const [last, setLast] = useState<Last | null>(null);
  const classId = course ?? open;
  if (id && classId && (last?.id !== id || last.classId !== classId)) setLast({ classId, id });
  return last;
}

export const LastStudent = createContext<Last | null>(null);

/** The student selected in the class list beside Bulletins, whom View as Student opens as. Null when this class has had
    none open, or they have left it. */
export function useLastStudent(classId: ClassId): StudentId | null {
  const last = use(LastStudent);
  return useDoor(() => {
    if (last?.classId !== classId) return null;
    const id = studentIdNow(last.id);
    return readStudents(classId, 'lastName').some(each => each.id === id) ? id : null;
  });
}
