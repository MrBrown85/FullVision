// What the class list and the header say of a class.
import { readAssessmentCount } from '../../../data-api/assessments.ts';
import { kept } from '../../../data-api/changes.ts';
import type { ClassDetails } from '../../../data-api/classDetails.ts';
import { readClassDetails, readEveryClass } from '../../../data-api/classDetails.ts';
import type { ClassState } from '../../../data-api/classes.ts';
import { readClassState } from '../../../data-api/classes.ts';
import { readCompetencies } from '../../../data-api/competencies.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { LABELS } from './labels.ts';

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const line = (...parts: readonly (string | false)[]): string => parts.filter(Boolean).join(' · ');

/** It didn't load and this device holds no students of it, so there is nothing to count. */
function isNotLoaded(of: ClassDetails, state: ClassState): boolean {
  return of.problem !== null || (state === 'failed' && !of.students);
}

/** On its picture: the block when it is short, or the first letters of its name. */
export function classBadge(of: ClassDetails): string {
  const { name, block } = of;
  if (/^[A-Z0-9]{1,2}$/.test(block)) return block;
  const [first = '?', second = ''] = name.split(/\s+/).filter(Boolean);
  return (first.charAt(0) + second.charAt(0)).toUpperCase();
}

/** "Block A · 27 Students". An archived class isn't read until it is picked, so until then it has no count. */
export function classLine(of: ClassDetails, state: ClassState): string {
  const { blockLabel, students, archived } = of;
  const isLost = isNotLoaded(of, state);
  const waits = isLost ? 'Not Loaded' : !archived && 'Loading…';
  const said = students === null || isLost ? waits : count(students, 'Student');
  return archived ? line(said, LABELS.archived) : line(blockLabel, said);
}

/** One line of the class list, as the Mac draws it. */
export interface ClassRow {
  readonly details: ClassDetails;
  readonly badge: string;
  readonly line: string;
}

/** Every class, in block order, the archived ones too. */
export const readClassRows = kept((): readonly ClassRow[] =>
  readEveryClass().map(of => ({ details: of, badge: classBadge(of), line: classLine(of, readClassState(of.id)) })),
);

/** "Block A · Grade 8 · 27 Students · 52 Assessments · 27 Competencies" */
export const readClassHeader = kept((classId: ClassId): string => {
  const of = readClassDetails(classId);
  const { folders, loose } = readCompetencies(classId);
  const competencies = folders.reduce((sum, folder) => sum + folder.competencies.length, loose.length);
  return of ? classHeader(of, readClassState(classId), readAssessmentCount(classId), competencies) : '';
});

export function classHeader(of: ClassDetails, state: ClassState, assessments: number, competencies: number): string {
  const about = [of.blockLabel, of.grade && `Grade ${of.grade}`];
  if (isNotLoaded(of, state)) return line(...about);
  return line(
    ...about,
    count(of.students ?? 0, 'Student'),
    count(assessments, 'Assessment'),
    count(competencies, 'Competency', 'Competencies'),
  );
}
