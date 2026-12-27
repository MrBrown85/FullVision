// Everything noticed in a class. Only the day is the new layer's so far: the rest comes with the Observations page.
import type { ClassId } from './ids.ts';
import { layer } from './parts.ts';

export * from '../data-api/classObservations.ts';

/** The class's own day, in place of today's file's. Never kept: it changes with no change to the class. */
export const readToday = (classId: ClassId): string => layer().today(classId);
