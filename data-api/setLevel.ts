// A competency's level set by hand, over the one worked out from scores, and the reason for it. The reason is the
// teacher's own note: it goes on nothing a student or a family reads. shared/calc.ts applies the level and saves it.
import { may } from './access.ts';
import { kept } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { CompetencyLevel } from './competencyLevels.ts';
import { levelOf } from './competencyLevels.ts';
import { meaningsOf } from './competencyScores.ts';
import type { ClassId, CompetencyId, StudentId } from './ids.ts';
import { competencyIdNow, studentIdNow } from './ids.ts';
import './layer.ts';
import { getSectionOverride, getSectionProficiencyRaw, roundLevel, setSectionOverride } from '../shared/calc.ts';
import { levelOrderFor, PROF_LABELS } from '../shared/constants.ts';
import { getSections } from '../shared/data-learning-map.ts';
import type { LevelNumber } from './marks.ts';
import { readStudents } from './students.ts';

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
const toLevel = (value: unknown): LevelNumber | null => LEVELS.find(level => level === Number(value)) ?? null;

/** The level set by hand and its reason, or null. */
export function setByHand(classId: ClassId, studentId: StudentId, id: CompetencyId): SetByHand | null {
  const set = getSectionOverride(classId, studentId, id);
  const level = toLevel(set?.level);
  return set && level ? { level, reason: textOf(set.reason) } : null;
}

export const readLevelByHand = kept((classId: ClassId, studentId: StudentId, id: CompetencyId): LevelByHand => {
  const raw = getSectionProficiencyRaw(classId, studentId, id);
  const meanings = meaningsOf(classId, id);
  const near = raw > 0 ? Math.max(1, Math.min(4, roundLevel(raw))) : 0;
  return {
    set: setByHand(classId, studentId, id),
    workedOut: levelOf(classId, raw),
    choices: levelOrderFor(classId).flatMap(each => {
      const level = toLevel(each);
      if (!level) return [];
      return { level, name: textOf(PROF_LABELS[level]), meaning: meanings[level] ?? '', isWorkedOut: level === near };
    }),
  };
});

/** Sets it, or with null takes it off, and the level the scores give comes back. False when it can't be: the student or
 * the competency is gone, there is no reason, or the teacher may not. */
export function setLevelByHand(
  classId: ClassId,
  studentId: StudentId,
  id: CompetencyId,
  set: SetByHand | null,
): boolean {
  const [student, competency] = [studentIdNow(studentId), competencyIdNow(id)];
  const isKnown =
    readStudents(classId, 'lastName').some(each => each.id === student) &&
    listOf(getSections(classId)).some(each => fieldsOf(each)['id'] === competency);
  if (!may(classId, 'edit') || !isKnown || (set && !set.reason.trim())) return false;
  // It is sent by the outbox, and the sync dot says if it can't be.
  setSectionOverride(classId, student, competency, set?.level ?? 0, set?.reason.trim() ?? '');
  return true;
}
