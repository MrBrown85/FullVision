// What the page saves, for the Mac. The way to take one back can't cross to Swift, so it waits here: the page has one
// message with Undo at a time, and this is always the last one's.
import type { ClassId, CompetencyId, StudentId } from '../../../data-api/ids.ts';
import type { LevelNumber } from '../../../data-api/marks.ts';
import type { SelfSaid } from '../../../data-api/selfAssessments.ts';
import { setSelfAssessment } from '../../../data-api/selfAssessments.ts';
import { saveGoal, saveReflection } from '../model/goals.ts';
import type { LevelProblem } from '../model/setLevel.ts';
import { clearLevel, saveLevel } from '../model/setLevel.ts';

let back: (() => void) | null = null;

/** Answers whether there is something to take back. */
function wait(undo: (() => void) | null): boolean {
  if (undo) back = undo;
  return undo !== null;
}

export function takeBackLast(): void {
  const undo = back;
  back = null;
  undo?.();
}

/** Null when it is saved. */
export function levelSaved(
  classId: ClassId,
  studentId: StudentId,
  id: CompetencyId,
  level: LevelNumber | null,
  reason: string,
): LevelProblem | null {
  return saveLevel(classId, studentId, id, { level, reason });
}

export function levelCleared(classId: ClassId, studentId: StudentId, id: CompetencyId): boolean {
  return wait(clearLevel(classId, studentId, id));
}

/** Blank takes the goal off, which can be taken back: then this is true. */
export function goalSaved(classId: ClassId, studentId: StudentId, id: CompetencyId, typed: string): boolean {
  return wait(saveGoal(classId, studentId, id, typed).undo);
}

export function reflectionSaved(
  classId: ClassId,
  studentId: StudentId,
  id: CompetencyId,
  words: string,
  confidence: number,
): boolean {
  return saveReflection(classId, studentId, id, { words, confidence });
}

/** Null takes off what the teacher entered, and what the student sent stands again. */
export function selfAssessmentSaved(
  classId: ClassId,
  studentId: StudentId,
  term: number | null,
  core: string,
  entered: SelfSaid | null,
): boolean {
  return setSelfAssessment(classId, studentId, { term, core }, entered);
}
