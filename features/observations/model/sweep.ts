// Sweep, on the iPhone: down the class with a tap or two each. A student is done once they have any observation of today,
// from any screen. Who was skipped is kept on this phone for the day.
import { readClassObservations, readToday } from '../../../data-api/classObservations.ts';
import { keepClassChoice, readClassChoice } from '../../../data-api/dashboardChoices.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { studentIdNow } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';

type SweepOrder = 'roster' | 'longest';

interface SweepTile {
  readonly id: StudentId;
  /** The first name, with as much of the last as tells two apart. */
  readonly tile: string;
  readonly name: string;
  readonly shortName: string;
  readonly isDone: boolean;
  readonly isSkipped: boolean;
}

interface Sweep {
  readonly order: SweepOrder;
  /** "4 of 27 Observed Today". */
  readonly heading: string;
  /** Once no one is left. */
  readonly ending: string;
  readonly tiles: readonly SweepTile[];
}

/** Those skipped today, by the ids they have now. */
function skippedIn(classId: ClassId): ReadonlySet<StudentId> {
  const [day, ids = ''] = readClassChoice('sweep-skipped', classId).split('|');
  if (day !== readToday(classId)) return new Set();
  const kept = ids.split(' ');
  return new Set(
    readStudents(classId, 'lastName')
      .map(({ id }) => id)
      .filter(id => kept.some(each => each === id)),
  );
}

function tileNames(students: readonly Student[]): ReadonlyMap<StudentId, string> {
  const short = ({ shortName, name }: Student): string => shortName || name;
  const initialled = (student: Student): string =>
    student.lastName ? `${short(student)} ${student.lastName.charAt(0)}.` : short(student);
  const isOnly = (nameOf: (student: Student) => string, student: Student): boolean =>
    students.filter(each => nameOf(each).toLowerCase() === nameOf(student).toLowerCase()).length === 1;
  return new Map(
    students.map(student => {
      if (isOnly(short, student)) return [student.id, short(student)];
      return [student.id, isOnly(initialled, student) ? initialled(student) : student.name];
    }),
  );
}

/** Never observed first, then the longest ago. A tie keeps the class's order. */
function longestFirst(classId: ClassId, students: readonly Student[]): readonly Student[] {
  const last = new Map<StudentId, string>();
  for (const { studentId, written } of readClassObservations(classId))
    if (written > (last.get(studentId) ?? '')) last.set(studentId, written);
  return [...students].sort((a, b) => (last.get(a.id) ?? '').localeCompare(last.get(b.id) ?? ''));
}

export function readSweep(classId: ClassId): Sweep {
  const roster = readStudents(classId, 'lastName');
  const order = readClassChoice('sweep-order', classId) === 'longest' ? 'longest' : 'roster';
  const [today, skipped, names] = [readToday(classId), skippedIn(classId), tileNames(roster)];
  const done = new Set(
    readClassObservations(classId).flatMap(({ studentId, day }) => (day === today ? studentId : [])),
  );
  const students = order === 'longest' ? longestFirst(classId, roster) : roster;
  const tiles = students.map(({ id, name, shortName }) => ({
    id,
    tile: names.get(id) ?? name,
    name,
    shortName: shortName || name,
    isDone: done.has(id),
    isSkipped: skipped.has(id),
  }));
  const observed = tiles.filter(({ isDone }) => isDone).length;
  const left = tiles.filter(({ isDone, isSkipped }) => !isDone && isSkipped).length;
  return {
    order,
    heading: `${observed} of ${tiles.length} Observed Today`,
    ending:
      observed === tiles.length
        ? 'Everyone has an observation today'
        : `No one left. ${left} ${left === 1 ? 'student' : 'students'} skipped for today.`,
    tiles,
  };
}

/** The next one after them, round to the start, who is neither done nor skipped. Null when no one is left. */
export function nextInSweep(classId: ClassId, after: StudentId): StudentId | null {
  const { tiles } = readSweep(classId);
  const at = tiles.findIndex(({ id }) => id === studentIdNow(after)) + 1;
  const round = [...tiles.slice(at), ...tiles.slice(0, Math.max(0, at - 1))];
  return round.find(({ isDone, isSkipped }) => !isDone && !isSkipped)?.id ?? null;
}

export const sweepOrdered = (classId: ClassId, order: SweepOrder): void =>
  keepClassChoice('sweep-order', classId, order);

export function skippedInSweep(classId: ClassId, studentId: StudentId, isSkipped: boolean): void {
  const id = studentIdNow(studentId);
  const others = [...skippedIn(classId)].filter(each => each !== id);
  const ids = isSkipped ? [...others, id] : others;
  keepClassChoice('sweep-skipped', classId, `${readToday(classId)}|${ids.join(' ')}`);
}
