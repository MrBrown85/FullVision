// An observation being written, besides its words.
import type { Assessment } from '../../../data-api/assessments.ts';
import type { AssessmentId, RowId, TagId } from '../../../data-api/ids.ts';
import type { Added, ObservationContext, ObservationType, Starter, Tag } from '../../../data-api/observations.ts';

export interface Note {
  readonly type: ObservationType | null;
  readonly context: ObservationContext | null;
  readonly tagIds: readonly TagId[];
  readonly assessmentId: AssessmentId | null;
  readonly mapLineId: RowId | null;
  /** The sentence of the starter put in it last. */
  readonly sentence: string | null;
}

export const blankNote = (assessmentId: AssessmentId | null): Note => ({
  type: null,
  context: null,
  tagIds: [],
  assessmentId,
  mapLineId: null,
  sentence: null,
});

interface Picks {
  readonly tags: readonly Tag[];
  readonly type: ObservationType | null;
}

/** With what the shorthand picked: its type takes over, and its tags join the others. */
export const withPicks = (note: Note, { tags, type }: Picks): Note => ({
  ...note,
  type: type ?? note.type,
  tagIds: [...new Set([...note.tagIds, ...tags.map(({ id }) => id)])],
});

/** With a starter's type and context, where none is chosen yet, and its tags. */
export const withStarter = (note: Note, { text, type, context, tags }: Starter): Note => ({
  ...withPicks(note, { tags, type: note.type ?? type }),
  context: note.context ?? context,
  sentence: text,
});

export const toggled = (tagIds: readonly TagId[], id: TagId): readonly TagId[] =>
  tagIds.includes(id) ? tagIds.filter(each => each !== id) : [...tagIds, id];

/** The latest due, or else given, first: the work an observation is most often about. */
export const newestWork = <Work extends Pick<Assessment, 'due' | 'assigned'>>(
  assessments: readonly Work[],
): readonly Work[] => [...assessments].sort((a, b) => (b.due || b.assigned).localeCompare(a.due || a.assigned));

/** What to say when it was not all saved. */
export function refusedWords(added: Added): string {
  switch (added) {
    case 'added':
    case 'no words':
      return '';
    case 'no room':
      return 'Couldn’t save on this device. Its storage is full.';
    case 'not allowed':
      return 'Not added. You can look at this class, but not change it.';
    case 'not found':
      return 'Not added. The student or the assessment is no longer in this class.';
  }
}
