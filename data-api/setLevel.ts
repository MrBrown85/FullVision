// A competency's level set by hand, over the one worked out from scores, and the reason for it. The reason is the
// teacher's own note: it goes on nothing a student or a family reads. shared/calc.ts applies the level and saves it.
import { may } from './access.ts';
import { kept } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { CompetencyLevel } from './competencyLevels.ts';
import { levelOf } from './competencyLevels.ts';
import { meaningsOf } from './competencyScores.ts';
import { holdSave } from './heldSave.ts';
import type { ClassId, CompetencyId, StudentId } from './ids.ts';
import { competencyIdNow, studentIdNow } from './ids.ts';
import './layer.ts';
import { getSectionOverride, getSectionProficiencyRaw, roundLevel, setSectionOverride } from '../shared/calc.ts';
import { levelOrderFor, PROF_LABELS } from '../shared/constants.ts';
import { getSections } from '../shared/data-learning-map.ts';
import { getOverrides, saveOverrides } from '../shared/data-overrides.ts';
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

/** The ids they go by now. Null when the student or the competency is gone, or the teacher may not. */
function placeOf(classId: ClassId, studentId: StudentId, id: CompetencyId) {
  const [student, competency] = [studentIdNow(studentId), competencyIdNow(id)];
  const isKnown =
    readStudents(classId, 'lastName').some(each => each.id === student) &&
    listOf(getSections(classId)).some(each => fieldsOf(each)['id'] === competency);
  return may(classId, 'edit') && isKnown ? { student, competency } : null;
}

/** The one cleared a moment ago, which Undo can still bring back. */
let cleared: { readonly student: StudentId; readonly competency: CompetencyId; readonly drop: () => boolean } | null =
  null;

/** Sets it, or with null takes it off, and the level the scores give comes back. False when it can't be: the student or
 * the competency is gone, there is no reason, or the teacher may not. */
export function setLevelByHand(
  classId: ClassId,
  studentId: StudentId,
  id: CompetencyId,
  set: SetByHand | null,
): boolean {
  const place = placeOf(classId, studentId, id);
  if (!place || (set && !set.reason.trim())) return false;
  const { student, competency } = place;
  if (cleared && studentIdNow(cleared.student) === student && competencyIdNow(cleared.competency) === competency) {
    cleared.drop(); // this one is newer
    cleared = null;
  }
  // It is sent by the outbox, and the sync dot says if it can't be.
  setSectionOverride(classId, student, competency, set?.level ?? 0, set?.reason.trim() ?? '');
  return true;
}

/** This student's levels set by hand, with this one in its place or, with null, left out. On this device only. */
function keepSet(classId: ClassId, student: StudentId, competency: CompetencyId, set: unknown): void {
  const all = fieldsOf(getOverrides(classId));
  const { [competency]: _gone, ...rest } = fieldsOf(all[student]);
  saveOverrides(classId, { ...all, [student]: set ? { ...rest, [competency]: set } : rest });
}

/** Clears it at once. It is sent when its message goes (heldSave.ts, `sendHeld`), so the way back that this answers with
 * keeps the date it was set, which says the reports it counts in. Null when there is none to clear. */
export function clearLevelByHand(classId: ClassId, studentId: StudentId, id: CompetencyId): (() => void) | null {
  const place = placeOf(classId, studentId, id);
  const was = place && getSectionOverride(classId, place.student, place.competency);
  if (!was) return null;
  const drop = holdSave(() => setLevelByHand(classId, studentId, id, null));
  keepSet(classId, place.student, place.competency, null);
  cleared = { ...place, drop };
  return () => {
    if (!drop()) return;
    cleared = null;
    const [student, competency] = [studentIdNow(studentId), competencyIdNow(id)];
    // One that has come from the server since stays.
    if (!getSectionOverride(classId, student, competency)) keepSet(classId, student, competency, was);
  };
}
