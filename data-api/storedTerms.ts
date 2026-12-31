// A class's reporting terms in the shape the shared rules for schools and school years read.
import type { ClassId } from './ids.ts';
import { layer } from './parts.ts';

export const storedTerms = (classId: ClassId) =>
  (layer().things.read(classId, 'class', classId)?.terms ?? []).map(({ number, name, starts, ends }) => ({
    ordinal: number,
    label: name,
    starts_on: starts,
    ends_on: ends,
  }));
