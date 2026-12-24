import { useState } from 'react';
import { useUncovered } from '../../../data-api/useUncovered.ts';
import type { NoteAsks } from '../model/notes.ts';
import { ALL_NOTES } from '../model/notes.ts';

/** The Observations tab's filters and search, and the private notes showing. */
export function useNotesView() {
  const [asks, setAsks] = useState<NoteAsks>(ALL_NOTES);
  const { uncovered, toggle } = useUncovered();
  return {
    asks,
    ask: (more: Partial<NoteAsks>) => setAsks({ ...asks, ...more }),
    uncovered,
    onShow: toggle,
  };
}

export type NotesView = ReturnType<typeof useNotesView>;
