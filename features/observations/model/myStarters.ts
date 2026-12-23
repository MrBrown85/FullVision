// My Sentence Starters: what the page shows and says, on the web and on the Mac.
import { kept } from '../../../data-api/changes.ts';
import type { ClassState } from '../../../data-api/classes.ts';
import { readClassState } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { NewStarter, Starter, TagGroup } from '../../../data-api/observations.ts';
import { readTags } from '../../../data-api/observations.ts';
import type { MyStarter } from '../../../data-api/starters.ts';
import { readMyStarters, readSuggestedStarters } from '../../../data-api/starters.ts';

export const WORDS = {
  title: 'My Sentence Starters',
  add: 'Add Starter',
  about: 'Used in all your classes. Type / in any observation box to use one; on the phone, tap a student.',
  order: 'Times Used counts every class. The ↑ ↓ order is how this list is sorted here; the menus sort by use.',
  none: 'No sentence starters yet. Here are six to begin with.',
  notLoaded: 'Sentence Starters Didn’t Load',
  notLoadedHint: 'Check your internet connection, then try again. Nothing you saved is lost.',
  full: 'Couldn’t save on this device. Its storage is full.',
} as const;

export interface StartersPage {
  /** In the teacher's own order. */
  readonly starters: readonly MyStarter[];
  /** Offered to a teacher known to have none. */
  readonly suggested: readonly Starter[];
  /** The list didn't load, so none showing doesn't mean there are none. */
  readonly isLost: boolean;
  /** What one can be tagged with: no class's own tags, because it is used in every class. */
  readonly tagGroups: readonly TagGroup[];
}

const KNOWN: readonly ClassState[] = ['here', 'offline'];

/** The list comes from the server with any class, so the open one says whether it has come. */
export const readStartersPage = kept((classId: ClassId): StartersPage => {
  const starters = readMyStarters();
  const state = readClassState(classId);
  const isNone = !starters.length;
  return {
    starters,
    suggested: isNone && KNOWN.includes(state) ? readSuggestedStarters() : [],
    isLost: isNone && state === 'failed',
    tagGroups: readTags(classId).filter(({ tags }) => !tags.some(({ id }) => id.startsWith('tag:'))),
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
