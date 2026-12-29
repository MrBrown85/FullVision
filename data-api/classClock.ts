// The day and the time where a class is, whatever zone the computer is in.
import { fieldsOf, textOf } from './check.ts';
import type { ClassId } from './ids.ts';
import './layer.ts';
import { clockIn } from './clockWords.ts';
import type { ClassClock } from './clockWords.ts';
import { COURSES } from '../shared/data.ts';

export type { ClassClock };

/** A class with no zone saved is in Vancouver, as for courseDayOf. */
export function clockOf(classId: ClassId): ClassClock {
  try {
    return clockIn(textOf(fieldsOf(fieldsOf(COURSES)[classId])['timezone']) || 'America/Vancouver');
  } catch {
    return clockIn('UTC'); // a zone this browser doesn't know: today is UTC's then too (courseDayOf)
  }
}

/** The day of a moment, where the class is: "2026-10-16". A day given stays that day. '' for neither. */
export function dayOfMoment(classId: ClassId, at: string): string {
  const moment = new Date(at);
  if (at.length <= 10 || Number.isNaN(moment.getTime())) return at.slice(0, 10);
  return clockOf(classId).day.format(moment);
}
