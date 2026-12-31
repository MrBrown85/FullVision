// A competency's level set by hand, over the one worked out from scores, and the reason for it. The reason is the
// teacher's own note: it goes on nothing a student or a family reads.
import { levelRead } from '../layer/grades/scale.ts';
import { PROF_LABELS } from '../shared/constants.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import type { CompetencyLevel } from './competencyLevels.ts';
import { levelOf } from './competencyLevels.ts';
import { meaningsOf } from './competencyScores.ts';
import { isPlace } from './goals.ts';
import type { ClassId, CompetencyId, StudentId } from './ids.ts';
import { levelOrder } from './levelOrder.ts';
import type { LevelNumber } from './marks.ts';
import { layer } from './parts.ts';

/** What the teacher set. */
export interface SetByHand {
  readonly level: LevelNumber;
  readonly reason: string;
}

interface LevelChoice {
  readonly level: LevelNumber;
  readonly name: string;
  /** What it means in this competency. */
  readonly meaning: string;
  /** The one the scores give. */
  readonly isWorkedOut: boolean;
}

export interface LevelByHand {
  readonly set: SetByHand | null;
  /** What the scores give, whatever is set. */
  readonly workedOut: CompetencyLevel;
  /** The four, in the class's order. */
  readonly choices: readonly LevelChoice[];
}

const LEVELS: readonly LevelNumber[] = [1, 2, 3, 4];

/** The level set by hand and its reason, or null. */
export function setByHand(classId: ClassId, student: StudentId, competency: CompetencyId): SetByHand | null {
  const set = layer().progress.read(classId, { student, competency }).level;
  const level = LEVELS.find(each => each === set?.level);
  return set && level ? { level, reason: set.reason } : null;
}

export const readLevelByHand = kept((classId: ClassId, studentId: StudentId, id: CompetencyId): LevelByHand => {
  const value = classGrades(classId)?.workedOut(studentId, id) ?? 0;
  const near = value > 0 ? Math.max(1, levelRead(value)) : 0;
  const meanings = meaningsOf(classId, id);
  return {
    set: setByHand(classId, studentId, id),
    workedOut: levelOf(classId, value),
    choices: levelOrder(classId).flatMap(each => {
      const level = LEVELS.find(one => one === each);
      if (!level) return [];
      return { level, name: PROF_LABELS[level] ?? '', meaning: meanings[level] ?? '', isWorkedOut: level === near };
    }),
  };
});

/** Sets it, or with null takes it off, and the level the scores give comes back. False when it can't be: the student or
    the competency is gone, there is no reason, or the teacher may not. */
export function setLevelByHand(
  classId: ClassId,
  student: StudentId,
  competency: CompetencyId,
  set: SetByHand | null,
): boolean {
  if (!isPlace(classId, student, competency)) return false;
  const put = set && { level: set.level, reason: set.reason.trim() };
  return layer().progress.setLevel(classId, { student, competency }, put) !== null;
}
