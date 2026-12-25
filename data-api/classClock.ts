// The day and the time where a class is, whatever zone the computer is in.
import { fieldsOf, textOf } from './check.ts';
import type { ClassId } from './ids.ts';
import './layer.ts';
import { clockWords } from './clockWords.ts';
import { COURSES } from '../shared/data.ts';

function clockIn(timeZone: string) {
  return {
    day: new Intl.DateTimeFormat('sv-SE', { timeZone }), // which writes a day as 2026-10-16
    /** "9:05 p.m." */
    time: (at: Date) => clockWords(at, timeZone),
    /** "9:05 PM" */
    plainTime: new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' }),
  };
}

export type ClassClock = ReturnType<typeof clockIn>;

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
