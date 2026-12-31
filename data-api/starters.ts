// The teacher's own list of sentence starters, the same in every class: what My Sentence Starters shows and changes.
// Adding one is in observations.ts (`addStarter`), which any observation box does too.
import { kept, rowKeyOf } from './changes.ts';
import { fieldsOf, listOf, numberOf } from './check.ts';
import type { StarterId } from './ids.ts';
import './layer.ts';
import { OBS_STARTER_SUGGESTIONS } from '../shared/constants.ts';
import {
  addObservationTemplates,
  getObservationTemplates,
  moveObservationTemplate,
  removeObservationTemplate,
  updateObservationTemplate,
} from '../shared/data-observations.ts';
import type { NewStarter, Starter } from './observations.ts';
import { toStarter } from './observationKinds.ts';

export interface MyStarter extends Starter {
  /** The row's own name, which stays when the server names a new starter (rowKeyOf). */
  readonly key: string;
  /** How many observations were written from it, in every class. */
  readonly uses: number;
}

/** In the teacher's own order. An observation box lists them by use (`readStarters`). */
export const readMyStarters = kept((): readonly MyStarter[] =>
  listOf(getObservationTemplates()).map(row => {
    const starter = toStarter(row);
    return { ...starter, key: rowKeyOf(starter.id), uses: numberOf(fieldsOf(row)['uses']) ?? 0 };
  }),
);

/** The six a teacher with none can begin with. They are nobody's yet, so each goes by its words. */
export const readSuggestedStarters = kept((): readonly Starter[] =>
  OBS_STARTER_SUGGESTIONS.map(row => toStarter({ ...row, id: row.text })),
);

// Each of these answers false when this device is full, so the change may be lost when FullVision closes.

export const addSuggestedStarters = (): boolean =>
  addObservationTemplates(null, structuredClone(OBS_STARTER_SUGGESTIONS)) !== null;

/** Also false, with nothing changed, when it is left with no words. */
export function changeStarter(starterId: StarterId, starter: NewStarter): boolean {
  const { text, type, context, tagIds } = starter;
  if (!text.trim()) return false;
  return updateObservationTemplate(null, starterId, { text, sentiment: type, context, dims: [...tagIds] }) !== false;
}

/** Up one place, or down one. */
export const moveStarter = (starterId: StarterId, by: -1 | 1): boolean =>
  moveObservationTemplate(null, starterId, by) !== false;

export const removeStarter = (starterId: StarterId): boolean => removeObservationTemplate(null, starterId) !== false;
