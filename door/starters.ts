// The teacher's own list of sentence starters, the same in every class: what My Sentence Starters shows and changes.
import { oneOf } from '../data-api/check.ts';
import { OBS_STARTER_SUGGESTIONS } from '../shared/constants.ts';
import { kept, rowKeyOf } from './changes.ts';
import type { StarterId } from './ids.ts';
import type { NewStarter, Starter } from './observations.ts';
import { keptStarter, shownStarter, TYPES } from './observations.ts';
import { layer } from './parts.ts';
import { usesOf } from './starterUse.ts';
import { toStarter } from '../data-api/observationKinds.ts';

export interface MyStarter extends Starter {
  /** The row's own name, which stays when the server names a new starter (rowKeyOf). */
  readonly key: string;
  /** How many observations were written from it, in every class. */
  readonly uses: number;
}

/** The six a teacher with none can begin with. They are nobody's yet, so each goes by its words. */
export const readSuggestedStarters = kept((): readonly Starter[] =>
  OBS_STARTER_SUGGESTIONS.map(row => toStarter({ ...row, id: row.text })),
);

/** In the teacher's own order. */
export const readMyStarters = kept((): readonly MyStarter[] =>
  (layer().own?.starters() ?? []).map(starter => ({
    ...shownStarter(starter),
    key: rowKeyOf(starter.id),
    uses: usesOf(starter.id),
  })),
);

export function addSuggestedStarters(): boolean {
  const { own } = layer();
  for (const { text, sentiment, context, dims } of OBS_STARTER_SUGGESTIONS)
    own?.addStarter({ words: text, type: oneOf(sentiment, TYPES), context, tags: dims });
  return own !== null;
}

/** False, with nothing changed, when it is left with no words. */
export const changeStarter = (id: StarterId, starter: NewStarter): boolean =>
  (layer().own?.setStarter(id, keptStarter(starter)) ?? null) !== null;

/** Up one place, or down one. */
export function moveStarter(id: StarterId, by: -1 | 1): boolean {
  layer().own?.moveStarter(id, by);
  return true;
}

export function removeStarter(id: StarterId): boolean {
  layer().own?.removeStarter(id);
  return true;
}
