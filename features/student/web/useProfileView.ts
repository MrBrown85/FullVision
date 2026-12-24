import { useState } from 'react';
import type { SaidFilter } from '../model/feedbackSaid.ts';
import { useKept } from './useKept.ts';

/** How the teacher has the Learner Profile: its term and an uncovered note are this visit's to this student. */
export function useProfileView() {
  const [filter, onFilter] = useKept<SaidFilter>('said', 'all', ['all', 'questions', 'plans']);
  const [term, setTerm] = useState<number | null>(null);
  const [isNoteShown, setIsNoteShown] = useState(false);
  return {
    filter,
    onFilter,
    /** Null for the term today is in. */
    term,
    setTerm,
    /** Show has been pressed on the student's private note. */
    isNoteShown,
    toggleNote: () => setIsNoteShown(!isNoteShown),
  };
}

export type ProfileView = ReturnType<typeof useProfileView>;
