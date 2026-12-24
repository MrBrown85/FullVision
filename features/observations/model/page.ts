// Everything the Observations page shows, from one call: the web page and the Mac app both ask this.
import {
  readClassObservations,
  readMayHaveOlder,
  readOlderComing,
  readToday,
} from '../../../data-api/classObservations.ts';
import { readClassState, readTerms } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { readMap } from '../../../data-api/observations.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { FeedAsked, Feed } from './feed.ts';
import { feedOf } from './feed.ts';
import type { NoteChip } from './filters.ts';
import { chips, hasFilters } from './filters.ts';

export interface ObservationsPage {
  readonly feed: Feed;
  readonly chips: readonly NoteChip[];
  /** A filter is on, other than the search and Open Concerns: Filter is blue, and Clear Filters works. */
  readonly isFiltered: boolean;
}

const DOOR = {
  readClassState,
  readMayHaveOlder,
  readOlderComing,
  readClassObservations,
  readStudents,
  readTerms,
  readMap,
  readToday,
};

export function readObservations(classId: ClassId, asked: FeedAsked, door = DOOR): ObservationsPage {
  const students = door.readStudents(classId, 'lastName');
  // One picked and then withdrawn is no longer picked: their notes went with them.
  const inClass = new Set(students.map(({ id }) => id));
  const filters = { ...asked.filters, students: asked.filters.students.filter(id => inClass.has(id)) };
  const noticed = {
    state: door.readClassState(classId),
    mayHaveOlder: door.readMayHaveOlder(classId),
    isOlderComing: door.readOlderComing(classId),
    notes: door.readClassObservations(classId),
    students,
    terms: door.readTerms(classId),
    map: door.readMap(classId),
    today: door.readToday(classId),
  };
  return {
    feed: feedOf(noticed, { ...asked, filters }),
    chips: chips(filters, students),
    isFiltered: hasFilters(filters),
  };
}
