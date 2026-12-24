import { useState } from 'react';
import type { StudentId } from '../../../data-api/ids.ts';
import type { SaidFilter } from '../model/feedbackSaid.ts';
import { useKept } from './useKept.ts';

/** How the teacher has the Learner Profile: its term and an uncovered note are this visit's to this student. */
export function useProfileView(studentId: StudentId) {
  const [filter, onFilter] = useKept<SaidFilter>('said', 'all', ['all', 'questions', 'plans']);
  const [chosen, setChosen] = useState<{ readonly of: StudentId; readonly term: number }>();
  const [uncovered, setUncovered] = useState<StudentId | null>(null);
  const isShown = uncovered === studentId;
  return {
    filter,
    onFilter,
    /** Null for the term today is in. */
    term: chosen?.of === studentId ? chosen.term : null,
    setTerm: (term: number) => setChosen({ of: studentId, term }),
    /** Show has been pressed on the student's private note. */
    isNoteShown: isShown,
    toggleNote: () => setUncovered(isShown ? null : studentId),
  };
}

export type ProfileView = ReturnType<typeof useProfileView>;
