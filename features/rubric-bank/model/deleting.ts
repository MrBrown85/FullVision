// Before a rubric is deleted: what uses it, whose scores go with it, and what stays (teacher/rubric-bank.ts).
import { kept } from '../../../data-api/changes.ts';
import type { AssessmentId, ClassId, RubricId } from '../../../data-api/ids.ts';
import { readRubricCopies } from '../../../data-api/linkedRubrics.ts';
import { areRubricsKept, readScoredByWork } from '../../../data-api/rubricDelete.ts';
import { readRubricUses, readWholeRubric } from '../../../data-api/wholeRubric.ts';
import { counted, listed } from './labels.ts';

interface RubricLosing {
  readonly id: AssessmentId;
  readonly title: string;
  readonly about: string;
}

export interface RubricDeletion {
  readonly title: string;
  readonly message: string;
  /** Each assessment on it, newest first, with "Oct 10 · 12 Students Scored". */
  readonly uses: readonly RubricLosing[];
  /** What happens to them. '' when nothing uses it. */
  readonly warning: string;
  /** Scores go with it for good. */
  readonly losesScores: boolean;
  /** For one linked with other classes. '' for the rest. */
  readonly linked: string;
}

const KEPT = 'It moves to Recently Deleted with its scores. You can restore it there for 30 days.';

/** Null when it is gone. */
export const readDeletion = kept((classId: ClassId, rubricId: RubricId): RubricDeletion | null => {
  const rubric = readWholeRubric(classId, rubricId);
  if (!rubric) return null;
  const scored = readScoredByWork(classId, rubricId);
  const uses = readRubricUses(classId, rubricId).map(({ id, title, day }) => {
    const students = scored[id] ?? 0;
    const about = [day, students ? counted(students, 'Student Scored', 'Students Scored') : ''];
    return { id, title: title || 'Untitled', about: about.filter(Boolean).join(' · ') };
  });
  const losesScores = Object.values(scored).some(students => students > 0);
  const isKept = areRubricsKept(classId);
  const end = isKept ? KEPT : 'This cannot be undone.';
  const lost = isKept ? KEPT : 'The rubric scores in these assessments will be deleted with it. This cannot be undone.';
  const copies = readRubricCopies(classId, rubricId).map(({ className }) => className);
  return {
    title: `Delete ${rubric.name}?`,
    message: uses.length
      ? `${counted(uses.length, 'assessment uses', 'assessments use')} this rubric.`
      : `No assessment uses this rubric. ${end}`,
    uses,
    warning: losesScores ? lost : uses.length ? `They will lose their rubric link.${isKept ? ` ${KEPT}` : ''}` : '',
    losesScores: losesScores && !isKept,
    linked: copies.length
      ? `This rubric is linked with ${listed(copies)}. ${copies.length === 1 ? 'That copy stays.' : 'Those copies stay.'}`
      : '',
  };
});
