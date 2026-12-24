import { useState } from 'react';
import type { AssessmentId, StudentId } from '../../../data-api/ids.ts';
import type { GradesGrouping } from '../model/grades.ts';
import { GROUPINGS } from '../model/grades.ts';
import type { PieceFilter } from '../model/pieces.ts';
import { useKept } from './useKept.ts';

/** How the teacher has the Grades tab, for every student. The open row is this student's alone. */
export function useGradesView(studentId: StudentId) {
  const [by, onBy] = useKept<GradesGrouping>(
    'group',
    'category',
    GROUPINGS.map(({ id }) => id),
  );
  const [filter, onFilter] = useKept<PieceFilter>('filter', 'all', ['all', 'assessed', 'missing']);
  const [withClass, setWithClass] = useKept<'class' | 'alone'>('class', 'alone', ['class', 'alone']);
  const [opened, setOpened] = useState<{ readonly of: StudentId; readonly id: AssessmentId }>();
  const open = opened?.of === studentId ? opened.id : null;
  return {
    by,
    onBy,
    filter,
    onFilter,
    withClass: withClass === 'class',
    onWithClass: (isOn: boolean) => setWithClass(isOn ? 'class' : 'alone'),
    open,
    /** One row is open at a time. */
    onToggle: (id: AssessmentId) => setOpened(id === open ? undefined : { of: studentId, id }),
  };
}

export type GradesView = ReturnType<typeof useGradesView>;
