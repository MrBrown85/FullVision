// Show, at the top of the Grader: whose grades ‹ and › go through, how many of each there are, and Return N Graded.
import { readGradeUnits } from '../../../data-api/groups.ts';
import type { GradeUnit } from '../../../data-api/groups.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { ReturnLists } from '../../../data-api/returns.ts';
import { readReturnLists, readToReturn, returnWords } from '../../../data-api/returns.ts';
import { readStudents } from '../../../data-api/students.ts';
import { LABELS } from './labels.ts';
import type { GraderPlace, GraderStep, IsListed, WhoShown } from './queue.ts';
import { countFrom, openUnit, stepsFrom, studentsOf, unitsInOrder } from './queue.ts';

const LISTS = { readGradeUnits, readReturnLists, readStudents };
const DOOR = { ...LISTS, readToReturn, returnWords };
type ListReads = typeof LISTS;
export type ShowReads = typeof DOOR;

interface WhoChoice {
  readonly show: WhoShown;
  readonly label: string;
  readonly count: number;
  readonly isOn: boolean;
  /** Nobody is in it: grey. */
  readonly isOff: boolean;
  /** Who is on the page once it is chosen: the same student, or its first when they aren't in it. */
  readonly opens: StudentId;
}

interface ReturnAll {
  /** "Return 3 Graded". */
  readonly label: string;
  /** "3 drafts: Avery, Mia and Sam can’t see them yet." */
  readonly tip: string;
}

export interface GraderShow {
  /** All once the rest have run out. The page keeps this as its place's `show`. */
  readonly on: WhoShown;
  /** "Show: To Return, 3". */
  readonly spoken: string;
  readonly choices: readonly WhoChoice[];
  /** Under the choices while grades wait. Null for none. Pressed, it is `returnAll`. */
  readonly returnAll: ReturnAll | null;
}

const CHOICES = ['toReturn', 'returned', 'all'] as const;

/** Whether a grade is in a choice: a group is when one of its members is. It is in Returned only once nobody's waits. */
function isIn(show: WhoShown, lists: ReturnLists): IsListed {
  if (show === 'all') return () => true;
  const waits = ({ members }: GradeUnit) => members.some(id => lists.toReturn.includes(id));
  if (show === 'toReturn') return waits;
  return unit => !waits(unit) && unit.members.some(id => lists.returned.includes(id));
}

/** Null with one student, on a reading benchmark, and in a class with no work and no Return. */
function countsOf(place: GraderPlace, door: ListReads) {
  const students = studentsOf(place, door);
  const lists = students.length > 1 ? door.readReturnLists(place.classId, place.assessmentId) : null;
  if (!lists) return null;
  const countIn = (those: readonly StudentId[]) => students.filter(id => those.includes(id)).length;
  const counts = { toReturn: countIn(lists.toReturn), returned: countIn(lists.returned), all: students.length };
  const chosen = place.show ?? 'all';
  const on: WhoShown = counts[chosen] ? chosen : 'all';
  return { lists, students, counts, on };
}

function listedOf(place: GraderPlace, door: ListReads): IsListed | undefined {
  const found = countsOf(place, door);
  return found ? isIn(found.on, found.lists) : undefined;
}

/** ‹ and ›, over whoever Show leaves out. */
export const stepsShown = (place: GraderPlace, door: ListReads = LISTS): readonly [GraderStep, GraderStep] =>
  stepsFrom(place, door, listedOf(place, door));

/** "2 of 5", among whoever Show is on. */
export const countShown = (place: GraderPlace, door: ListReads = LISTS): string =>
  countFrom(place, door, listedOf(place, door));

export function showOf(place: GraderPlace, door: ShowReads = DOOR): GraderShow | null {
  const found = countsOf(place, door);
  if (!found) return null;
  const { lists, students, counts, on } = found;
  const units = unitsInOrder(place, door);
  const open = openUnit(place, door)?.studentId ?? place.studentId;
  const opens = (show: WhoShown): StudentId => {
    const listed = units.filter(isIn(show, lists));
    return (listed.find(({ studentId }) => studentId === open) ?? listed[0])?.studentId ?? open;
  };
  const waiting = door.readToReturn(place.classId, place.assessmentId, students);
  return {
    on,
    spoken: `${LABELS.show}: ${LABELS[on]}, ${counts[on]}`,
    choices: CHOICES.map(show => ({
      show,
      label: LABELS[show],
      count: counts[show],
      isOn: show === on,
      isOff: !counts[show],
      opens: opens(show),
    })),
    returnAll: waiting && { label: door.returnWords(waiting.students.length).label, tip: waiting.who },
  };
}
