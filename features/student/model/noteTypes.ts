// The four types an observation can have, in order.
import type { ObservationType } from '../../../data-api/observations.ts';

export const NOTE_TYPES = [
  { id: 'strength', name: 'Strength' },
  { id: 'growth', name: 'Growth' },
  { id: 'concern', name: 'Concern' },
  { id: 'note', name: 'Note' },
] as const satisfies readonly { readonly id: ObservationType; readonly name: string }[];

/** '' for an observation with no type. */
export const typeName = (type: ObservationType | null): string => NOTE_TYPES.find(({ id }) => id === type)?.name ?? '';
