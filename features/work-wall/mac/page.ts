// The Work Wall in one answer, for the Mac.
import { readAssignments } from '../../../data-api/classAssignments.ts';
import { readClass } from '../../../data-api/classes.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { hasWorkWall } from '../../../data-api/workWall.ts';
import type { Wall, WallShow, WallSort } from '../model/wall.ts';
import { firstSort, readWall, WALL_SORTS } from '../model/wall.ts';

export interface WallAsked {
  /** Null as the wall opens: it starts with the work to grade, or by level once all of it is graded. */
  readonly sort: WallSort | null;
  readonly show: WallShow;
  /** A criterion or competency to look at the work by, '' for the whole of it. */
  readonly by: string;
}

interface WallSortChoice {
  readonly id: WallSort;
  readonly name: string;
}

export interface WallShown {
  /** "Cell Microscope Lab", for the iPhone. */
  readonly title: string;
  /** "Cell Microscope Lab · Science 8". */
  readonly about: string;
  readonly sort: WallSort;
  readonly sorts: readonly WallSortChoice[];
  readonly wall: Wall;
}

/** Null when there is no work to show any more: the wall goes. */
export function readWorkWall(classId: ClassId, id: AssessmentId, asked: WallAsked): WallShown | null {
  if (!hasWorkWall(classId, id)) return null;
  const title = readAssignments(classId).find(work => work.id === id)?.title ?? '';
  const sort = asked.sort ?? firstSort(classId, id);
  return {
    title,
    about: [title, readClass(classId)?.name].filter(Boolean).join(' · '),
    sort,
    sorts: WALL_SORTS,
    wall: readWall(classId, id, sort, asked.show, asked.by),
  };
}
