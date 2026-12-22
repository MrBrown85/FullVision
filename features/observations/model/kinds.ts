// An observation's types and contexts, in their order and words.
import type { ObservationContext, ObservationType } from '../../../data-api/observations.ts';

export const TYPES = [
  { id: 'strength', name: 'Strength' },
  { id: 'growth', name: 'Growth' },
  { id: 'concern', name: 'Concern' },
  { id: 'note', name: 'Note' },
] as const satisfies readonly { readonly id: ObservationType; readonly name: string }[];

export const CONTEXTS = [
  { id: 'whole-class', name: 'Whole class' },
  { id: 'small-group', name: 'Small group' },
  { id: 'independent', name: 'Independent' },
  { id: 'presentation', name: 'Presentation' },
  { id: 'discussion', name: 'Discussion' },
] as const satisfies readonly { readonly id: ObservationContext; readonly name: string }[];

export const typeName = (type: ObservationType): string => TYPES.find(({ id }) => id === type)?.name ?? '';
export const contextName = (context: ObservationContext): string =>
  CONTEXTS.find(({ id }) => id === context)?.name ?? '';
