// Setting a competency's level by hand: what saving it asks for, and taking it back.
import type { ClassId, CompetencyId, StudentId } from '../../../data-api/ids.ts';
import type { LevelNumber } from '../../../data-api/marks.ts';
import { setByHand, setLevelByHand } from '../../../data-api/setLevel.ts';
import { LABELS } from './labels.ts';

export type LevelProblem = 'level' | 'reason' | 'failed';

export const PROBLEM_WORDS: Readonly<Record<LevelProblem, string>> = {
  level: LABELS.selectLevel,
  reason: LABELS.reasonRequired,
  failed: LABELS.notSaved,
};

/** Saves the level at once, for every screen and for what is returned to students. Null when it is saved. */
export function saveLevel(
  classId: ClassId,
  studentId: StudentId,
  id: CompetencyId,
  asked: { readonly level: LevelNumber | null; readonly reason: string },
): LevelProblem | null {
  const { level, reason } = asked;
  if (!level) return 'level';
  if (!reason.trim()) return 'reason';
  return setLevelByHand(classId, studentId, id, { level, reason }) ? null : 'failed';
}

/** Takes the level and its reason off at once. Answers with the way to put both back, or null when nothing was set. */
export function clearLevel(classId: ClassId, studentId: StudentId, id: CompetencyId): (() => void) | null {
  const was = setByHand(classId, studentId, id);
  if (!was || !setLevelByHand(classId, studentId, id, null)) return null;
  // Another level may have been set since: that one is newer, and stays.
  return () => {
    if (!setByHand(classId, studentId, id)) setLevelByHand(classId, studentId, id, was);
  };
}
