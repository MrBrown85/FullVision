// A class's reporting terms as a teacher types them. The rules and the schools' published dates are the same for either
// layer: only the day it is comes from the class.
import type { ClassId } from './ids.ts';
import { dayIn, layer } from './parts.ts';

export {
  mostTerms,
  numberTerms,
  partOfYear,
  readSchools,
  schoolDatesYear,
  schoolOf,
  schoolTerms,
  termsError,
  termsOfPart,
} from '../data-api/termDates.ts';
export type * from '../data-api/termDates.ts';

/** Today where the class is, or where this device is. */
export const todayFor = (classId: ClassId | null): string =>
  classId ? layer().today(classId) : dayIn(Intl.DateTimeFormat().resolvedOptions().timeZone);
