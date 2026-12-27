// What is in of one student's work: every hand-in they are graded on now, and which of two tries it is.
import type { Cell } from '../data-api/marks.ts';
import type { Revision } from '../layer/revision.ts';
import { revisionIn } from '../layer/revision.ts';
import type { StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { markOn } from './separate.ts';
import { oldestFirst } from '../layer/when.ts';

export type Handin = ReturnType<ReturnType<typeof layer>['handins']['of']>[number];

/** `isOwn`: only what the student sent, whoever is graded with them. */
export type WorkCell = Cell & { readonly isOwn?: boolean };

/** Those whose hand-in is one, in the group's order. Empty for a student who hands in alone. */
export function sendersOf({ classId, studentId, assessmentId }: Cell): readonly StudentId[] {
  const groups = layer()
    .teams.on(classId, assessmentId)
    .filter(({ isTogether, members }) => isTogether && members.length > 1);
  return groups.find(({ members }) => members.includes(studentId))?.members ?? [];
}

export const isTogether = (cell: WorkCell): boolean => !cell.isOwn && sendersOf(cell).length > 0;

const allOf = ({ classId, studentId, assessmentId }: Cell): readonly Handin[] =>
  layer().handins.of(classId, { student: studentId, work: assessmentId });

/** The student's own, the newest first. */
const ownOf = (cell: Cell): readonly Handin[] => allOf(cell).filter(({ student }) => student === cell.studentId);

/** What a student who hands in alone was asked to do again, with both tries once the second is in. */
export interface Again {
  readonly asked: Revision;
  readonly first: Handin | null;
  readonly second: Handin | null;
}

export function againOf(cell: WorkCell): Again | null {
  const asked = isTogether(cell) ? null : revisionIn(markOn(cell));
  if (!asked) return null;
  const own = ownOf(cell);
  const [newest] = own;
  return {
    asked,
    first: own.find(({ version }) => version <= asked.version) ?? null,
    second: newest && newest.version > asked.version ? newest : null,
  };
}

/** Every hand-in the student is graded on: their own newest, or each group member's, the first sent first. `isFirst`: the
    first try, while a second is in. */
export function sentOf(cell: WorkCell, isFirst = false): readonly Handin[] {
  if (isFirst) {
    const again = againOf(cell);
    return again?.second && again.first ? [again.first] : [];
  }
  if (!isTogether(cell)) return ownOf(cell).slice(0, 1);
  const all = allOf(cell);
  const newest = all.filter((each, at) => all.findIndex(({ student }) => student === each.student) === at);
  return newest.sort((one, other) => oldestFirst(one.at, other.at));
}

/** Their pages, in order: a group's in the group's own order. */
export function pagesOf(cell: WorkCell, isFirst = false): Handin['files'] {
  const place = sendersOf(cell);
  const parts = [...sentOf(cell, isFirst)];
  if (isTogether(cell)) parts.sort((one, other) => placeIn(place, one) - placeIn(place, other));
  return parts.flatMap(({ files }) => files.filter(({ kind }) => kind === 'page'));
}
const placeIn = (members: readonly StudentId[], { student }: Handin): number =>
  student ? members.indexOf(student) : 0;
