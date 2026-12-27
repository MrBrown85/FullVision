// A class's No School days. What a day moved is kept with it, so taking the day off can put each date back.
import type { Edit } from './change.ts';
import type { DayMove } from './fields.ts';
import type { ClassId } from './ids.ts';
import { slotId } from './slot.ts';
import { editsOf } from './things.ts';
import type { Things } from './things.ts';

export interface NoSchool {
  /** By the day, as YYYY-MM-DD. */
  days(classId: ClassId): ReadonlyMap<string, readonly DayMove[]>;
  /** The edits that mark a day, with what it moves, or with null take it off. */
  marking(classId: ClassId, day: string, moves: readonly DayMove[] | null): readonly Edit[];
}

export function openNoSchool({ things }: { readonly things: Things }): NoSchool {
  return {
    days: classId => new Map(things.list(classId, 'noschool').map(({ day, moves }) => [day, moves])),
    marking: (classId, day, moves) =>
      editsOf('noschool', slotId('noschool', classId, day), {
        here: moves !== null,
        ...(moves && { day, moves }),
      }),
  };
}
