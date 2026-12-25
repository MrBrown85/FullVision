// My Sentence Starters: what the page shows and says, on the web and on the Mac.
import { kept } from '../../../data-api/changes.ts';
import type { ClassState } from '../../../data-api/classes.ts';
import { readTeacherState } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { NewStarter, Starter, TagGroup } from '../../../data-api/observations.ts';
import { readTags } from '../../../data-api/observations.ts';
import type { MyStarter } from '../../../data-api/starters.ts';
import { readMyStarters, readSuggestedStarters } from '../../../data-api/starters.ts';
import type { ContextNamed, TypeNamed } from './box.ts';
import { CONTEXTS, TYPES } from './kinds.ts';

export interface StartersPage {
  /** In the teacher's own order. */
  readonly starters: readonly MyStarter[];
  /** Offered to a teacher known to have none. */
  readonly suggested: readonly Starter[];
  /** The list didn't load, and this device has no copy: what shows, if anything, is not all of it. */
  readonly isLost: boolean;
  /** None on this device, and the server is slow to say whether that is right: the page says that it is checking. */
  readonly isChecking: boolean;
  /** Whether a new one can be added. It is numbered from the list, so without the list it would land in the wrong place. */
  readonly canAdd: boolean;
  /** What one can be tagged with: no class's own tags, because it is used in every class. */
  readonly tagGroups: readonly TagGroup[];
  readonly types: readonly TypeNamed[];
  readonly contexts: readonly ContextNamed[];
}

const KNOWN: readonly ClassState[] = ['here', 'offline'];

/** The list comes from the server with any class, so a class says whether it has come. */
export const readStartersPage = kept((classId: ClassId): StartersPage => {
  const starters = readMyStarters();
  const { state, hasCopy } = readTeacherState(classId);
  const isNone = !starters.length;
  const isKnown = KNOWN.includes(state);
  const isLost = state === 'failed' && (isNone || !hasCopy);
  return {
    starters,
    suggested: isNone && isKnown ? readSuggestedStarters() : [],
    isLost,
    isChecking: isNone && state === 'unchecked',
    canAdd: isKnown || (!isNone && !isLost && state !== 'coming'),
    tagGroups: readTags(classId).filter(({ tags }) => !tags.some(({ id }) => id.startsWith('tag:'))),
    types: TYPES.map(({ id, name }) => ({ id, name })),
    contexts: CONTEXTS,
  };
});

/** What a form starts with: a starter's own, or nothing. */
export const formOf = (starter: Starter | null): NewStarter => ({
  text: starter?.text ?? '',
  type: starter?.type ?? null,
  context: starter?.context ?? null,
  tagIds: starter?.tags.map(({ id }) => id) ?? [],
});

export const deleteWords = (text: string): string =>
  `Delete “${text}” from all your classes? Observations already written with it stay as they are.`;
