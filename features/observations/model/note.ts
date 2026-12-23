// An observation being written, besides its words.
import type { Assessment } from '../../../data-api/assessments.ts';
import type { AssessmentId, RowId, TagId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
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

export interface Picks {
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

/** "Lab Safety Contract · 3 students", or "Amara Osei · Lab Safety Contract". */
export function aboutWords(students: readonly Student[], work: string | null, isAboutWork: boolean): string {
  const [first] = students;
  const who = students.length === 1 && !isAboutWork ? first?.name : countWords(students.length);
  if (!students.length) return work ?? '';
  return (isAboutWork ? [work, who] : [who, work]).filter(Boolean).join(' · ');
}

const countWords = (count: number): string => `${count} ${count === 1 ? 'student' : 'students'}`;

/** "Your observation for Amara", in the note under Save as Starter. */
export function forWhom(students: readonly Student[]): string {
  const [first] = students;
  if (!first) return '';
  return students.length === 1 ? ` for ${first.shortName}` : ' for these students';
}

/** "Amara flagged", or "3 students flagged". */
export const flaggedWords = (students: readonly Student[]): string =>
  `${students.length === 1 ? students[0]?.shortName : countWords(students.length)} flagged`;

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
