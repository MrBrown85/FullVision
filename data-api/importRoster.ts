// Import Roster: saving what a teacher ticked in a class list, all at once, and taking back the students it added.
import { may } from './access.ts';
import { readCards } from './cards.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { NewStudent } from './enrolment.ts';
import { reenrol, rowOf } from './enrolment.ts';
import type { ClassId, StudentId } from './ids.ts';
import { studentIdNow, toStudentId } from './ids.ts';
import './layer.ts';
import { getQuickObs } from '../shared/data-observations.ts';
import { getOverrides } from '../shared/data-overrides.ts';
import { getStudentProfileSummaries } from '../shared/data-profile-summaries.ts';
import { getStudents, saveStudents } from '../shared/data-roster.ts';
import { getAssignmentStatuses } from '../shared/data-scoring.ts';
import { getScores } from '../shared/data-shape-upgrades.ts';
import { getFlags, getGoals, getNotes, getReflections } from '../shared/data-student-records.ts';
import { getCourseSubmissions } from '../shared/data-student-work.ts';
import { getTermRatings } from '../shared/data-term-ratings.ts';
import { withdrawStudent } from '../shared/data-withdrawn.ts';

/** What the file changes about a student already in the class. A detail it doesn't have is not here. */
export interface RosterChange {
  readonly id: StudentId;
  readonly details: Readonly<
    Partial<Record<'firstName' | 'lastName' | 'preferred' | 'pronouns' | 'number' | 'born', string>>
  >;
  /** Added to those they have. */
  readonly codes: readonly string[];
}

export interface RosterImport {
  readonly added: readonly NewStudent[];
  readonly changed: readonly RosterChange[];
  /** Withdrawn ones who come back, with every score. */
  readonly returned: readonly StudentId[];
  readonly withdrawn: readonly StudentId[];
}

function changed(row: Readonly<Record<string, unknown>>, { details, codes }: RosterChange) {
  const { number, born, ...names } = details;
  const now = {
    ...row,
    ...names,
    ...(number !== undefined && { studentNumber: number }),
    ...(born !== undefined && { dateOfBirth: born }),
    designations: [...new Set([...listOf(row['designations']).map(textOf), ...codes])],
  };
  return { ...now, sortName: `${textOf(fieldsOf(now)['lastName'])} ${textOf(fieldsOf(now)['firstName'])}`.trim() };
}

/** The new students' ids, in the order they were given. Null when nothing was saved. */
export function saveImport(classId: ClassId, wanted: RosterImport): readonly StudentId[] | null {
  if (!may(classId, 'manage')) return null;
  const added = wanted.added.map(student => rowOf(classId, student));
  const roster = listOf(getStudents(classId)).map(fieldsOf);
  const rows = roster.map(row => {
    const change = wanted.changed.find(({ id }) => studentIdNow(id) === row['id']);
    return change ? changed(row, change) : row;
  });
  // The outbox sends it, and the sync dot says if it can't.
  if (added.length || wanted.changed.length) saveStudents(classId, [...rows, ...added])?.catch(() => {});
  for (const id of wanted.returned) reenrol(classId, id);
  for (const id of wanted.withdrawn) withdrawStudent(classId, studentIdNow(id));
  return added.map(({ id }) => toStudentId(id));
}

const RECORDS = [
  getScores,
  getQuickObs,
  getNotes,
  getGoals,
  getReflections,
  getFlags,
  getTermRatings,
  getOverrides,
  getStudentProfileSummaries,
];

/** Anything is recorded for them, or they have a card in hand or work sent. */
function hasWork(classId: ClassId, id: string, cardHolders: readonly StudentId[]): boolean {
  const isRecorded = RECORDS.some(read => {
    const kept = fieldsOf(read(classId))[id];
    return typeof kept === 'object' && kept !== null ? Object.keys(kept).length > 0 : Boolean(kept);
  });
  return (
    isRecorded ||
    Object.keys(fieldsOf(getAssignmentStatuses(classId))).some(key => key.startsWith(`${id}:`)) ||
    listOf(fieldsOf(getCourseSubmissions(classId))['submissions']).some(
      sent => fieldsOf(sent)['enrollment_id'] === id,
    ) ||
    cardHolders.some(holder => holder === id)
  );
}

/** Takes the students an import added out of the class, except any with work. Withdrawing keeps them where Re-enrol is:
 * deleting them for good waits for Colin's review. Answers with the ids that stayed. */
export async function undoImport(classId: ClassId, added: readonly StudentId[]): Promise<readonly StudentId[]> {
  if (!may(classId, 'manage')) return added;
  const cards = (await readCards(classId)) ?? [];
  const holders = cards.filter(({ printed, opened }) => printed || opened).map(({ studentId }) => studentId);
  return added.filter(id => {
    const now = studentIdNow(id);
    if (hasWork(classId, now, holders)) return true;
    withdrawStudent(classId, now);
    return false;
  });
}
