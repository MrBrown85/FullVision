// The day and the time where a class is, whatever zone the computer is in.
import { clockIn } from '../data-api/clockWords.ts';
import type { ClassClock } from '../data-api/clockWords.ts';
import type { ClassId } from './ids.ts';
import { layer } from './parts.ts';

export type { ClassClock };

export function clockOf(classId: ClassId): ClassClock {
  try {
    return clockIn(layer().things.read(classId, 'class', classId)?.timeZone ?? 'America/Vancouver');
  } catch {
    return clockIn('UTC'); // a zone this browser doesn't know
  }
}

/** The day of a moment, where the class is: "2026-10-16". A day given stays that day. '' for neither. */
export function dayOfMoment(classId: ClassId, at: string): string {
  const moment = new Date(at);
  if (at.length <= 10 || Number.isNaN(moment.getTime())) return at.slice(0, 10);
  return clockOf(classId).day.format(moment);
}
