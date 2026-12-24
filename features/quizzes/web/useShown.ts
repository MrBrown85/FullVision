import { useState } from 'react';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { readShowLists } from '../../../data-api/showLists.ts';
import { readStudents } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { QuizShow } from '../model/card.ts';

const NOBODY: readonly StudentId[] = [];

/** The students the Assignments page's Show means, and those it has meant since this page opened: grading one takes
 * nobody off the list. */
export function useShown(classId: ClassId, assessmentId: AssessmentId, show: QuizShow | null): readonly StudentId[] {
  const now = useDoor(() => {
    if (!show) return NOBODY;
    const everyone = readStudents(classId, 'lastName').map(({ id }) => id);
    return readShowLists(classId, everyone)[assessmentId]?.[show] ?? NOBODY;
  });
  const [held, setHeld] = useState(now);
  if (!now.every(id => held.includes(id))) setHeld([...new Set([...held, ...now])]);
  return held;
}
