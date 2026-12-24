// One student's files for one assessment, against what is in there: what may be done, and whether they are ready to add.
import type { WorkIn } from '../../../data-api/addWork.ts';
import { MOST_PAGES } from '../../../data-api/addWork.ts';
import type { AssessmentId } from '../../../data-api/ids.ts';
import type { Cell } from '../../../data-api/marks.ts';
import type { Standing } from './choices.ts';
import { pickOf, standingOf } from './choices.ts';
import type { NotAdded } from './notAdded.ts';
import type { PileFile } from './pile.ts';
import { forIdOf } from './pile.ts';
import type { Adding } from './run.ts';
import { goingIds, tryOf } from './run.ts';
import type { PageStudent } from './where.ts';
import { workFor } from './where.ts';

export interface Spot extends Standing {
  readonly forId: AssessmentId | null;
  readonly cell: Cell;
  /** Without those on their way. */
  readonly files: readonly PileFile[];
  readonly pages: number;
  readonly work: WorkIn | null;
  readonly refused: NotAdded | null;
  /** The server hasn't answered for the last ones. */
  readonly isGoing: boolean;
  readonly isReady: boolean;
  readonly mustChoose: boolean;
}

function spotOf({ pile, run }: Adding, student: PageStudent, forId: AssessmentId | null, isOut: ReadonlySet<string>) {
  const cell = {
    classId: student.classId,
    studentId: student.studentId,
    assessmentId: forId ?? student.assessmentId,
  };
  const files = pile.files.filter(
    file => file.studentId === student.studentId && forIdOf(file) === forId && !isOut.has(file.id),
  );
  const pages = files.reduce((sum, file) => sum + file.pages, 0);
  const work = forId ? workFor(cell) : student.work;
  const standing = standingOf(work, pickOf(pile, student.studentId, forId));
  const last = tryOf(run, student.studentId, forId);
  const refused = files.length ? (last?.refused ?? null) : null;
  // Said once why they don't fit; it isn't asked again until they do.
  const isOver = standing.chosen === 'add' && (work?.photos ?? 0) + pages > MOST_PAGES;
  const mayGo = !work || (standing.chosen !== null && standing.chosen !== 'skip');
  return {
    ...standing,
    forId,
    cell,
    files,
    pages,
    work,
    refused,
    isGoing: last !== undefined && !last.refused,
    isReady: files.length > 0 && mayGo && !(isOver && refused?.why === 'too_many_pages'),
    mustChoose: files.length > 0 && work !== null && standing.chosen === null,
  };
}

/** The page's own assessment first, then each other one a file of theirs is for. */
export function spotsOf(adding: Adding, student: PageStudent): readonly Spot[] {
  const isOut = goingIds(adding.run);
  const { studentId } = student;
  const others = [
    ...adding.pile.files.filter(file => file.studentId === studentId).map(forIdOf),
    ...adding.run.tries.filter(each => each.cell.studentId === studentId && !each.refused).map(({ forId }) => forId),
  ].filter(id => id !== null);
  return [null, ...new Set(others)].map(forId => spotOf(adding, student, forId, isOut));
}
