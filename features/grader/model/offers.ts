// What an empty comment box offers, to press instead of typing.
import type { GradeUnit } from '../../../data-api/groups.ts';
import { readGradeUnits } from '../../../data-api/groups.ts';
import type { RowId } from '../../../data-api/ids.ts';
import { hasName, withName } from '../../../data-api/keptComments.ts';
import { readMarked } from '../../../data-api/marking.ts';
import type { Cell } from '../../../data-api/marks.ts';
import { readStudents } from '../../../data-api/students.ts';
import { unitsInOrder } from './queue.ts';

const DOOR = { readGradeUnits, readMarked, readStudents };

/** A comment given to someone else on the same criterion. */
export interface SameAs {
  /** The student's first name, or the group's. */
  readonly who: string;
  /** What the box takes: their words, with this student's name in place of theirs. */
  readonly text: string;
}

const MOST = 3;

/** Same As: three at most, each once. Those above in the class come first, nearest first, then those below. A group has no
    one name to change, so to or from a group a comment that names its student is left out. */
export function sameAs(cell: Cell, rowId: RowId, door: typeof DOOR = DOOR): readonly SameAs[] {
  const { classId, studentId, assessmentId } = cell;
  const students = door.readStudents(classId, 'lastName');
  const namesOf = ({ members }: GradeUnit) =>
    students.filter(({ id }) => members.includes(id)).map(({ shortName }) => shortName);
  const units = unitsInOrder({ ...cell, order: students.map(({ id }) => id), byGroup: false, opened: null }, door);
  const at = units.findIndex(({ members }) => members.includes(studentId));
  const open = units[at];
  if (!open) return [];
  const [name = ''] = namesOf(open);
  const offers = [...units.slice(0, at).reverse(), ...units.slice(at + 1)].flatMap(unit => {
    const words = door.readMarked(classId, unit.studentId, assessmentId).comments[rowId]?.comment ?? '';
    const names = namesOf(unit);
    const [who = ''] = names;
    if (!unit.group && !open.group) return { who, text: withName(words, who, name) };
    return names.some(each => hasName(words, each)) ? [] : { who: unit.group || who, text: words };
  });
  return offers.filter(({ text }, i) => text && offers.findIndex(offer => offer.text === text) === i).slice(0, MOST);
}
