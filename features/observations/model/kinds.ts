// An observation's types and contexts, in their order and words. A type's colour is its dot's in a list.
import type { ObservationContext, ObservationType } from '../../../data-api/observations.ts';

export const TYPES = [
  { id: 'strength', name: 'Strength', colour: 'var(--score-3)' },
  { id: 'growth', name: 'Growth', colour: 'var(--active)' },
  { id: 'concern', name: 'Concern', colour: 'var(--score-2)' },
  { id: 'note', name: 'Note', colour: 'var(--obs-note)' },
] as const satisfies readonly { readonly id: ObservationType; readonly name: string; readonly colour: string }[];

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
