// What is set on each competency for one student: the teacher's goal, and what the student says of themselves in it.
import { may } from './access.ts';
import { kept } from './changes.ts';
import type { ClassId, CompetencyId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { turnBack } from './pressed.ts';

/** A goal, and the moment it was set. */
export interface Goal {
  readonly text: string;
  /** '' when it isn't known. */
  readonly at: string;
}

export interface CompetencyGoal {
  readonly id: CompetencyId;
  /** Null with none. */
  readonly goal: Goal | null;
  /** The student's own words, '' for none, and how confident they are: 1 Beginning to 4 Leading, 0 for not said. */
  readonly words: string;
  readonly confidence: number;
  readonly reflectedAt: string;
}

/** Each of the class's competencies, in its order. */
export const readGoals = kept((classId: ClassId, studentId: StudentId): readonly CompetencyGoal[] => {
  const { progress, things } = layer();
  return things.list(classId, 'competency').map(({ id }) => {
    const { goal, said } = progress.read(classId, { student: studentId, competency: id });
    return {
      id,
      goal: goal && { text: goal.words, at: goal.at },
      words: said?.words ?? '',
      confidence: said?.confidence ?? 0,
      reflectedAt: said?.at ?? '',
    };
  });
});

/** Whether both are still in the class, and the teacher may change them. */
export function isPlace(classId: ClassId, student: StudentId, competency: CompetencyId): boolean {
  const { things } = layer();
  return Boolean(
    may(classId, 'edit') && things.read(classId, 'student', student) && things.read(classId, 'competency', competency),
  );
}

/** Sets the goal, or with null takes it off. False when it can't be. */
export function setGoal(classId: ClassId, student: StudentId, competency: CompetencyId, goal: Goal | null): boolean {
  if (!isPlace(classId, student, competency)) return false;
  layer().progress.setGoal(classId, { student, competency }, goal?.text ?? null, goal?.at || undefined);
  return true;
}

/** Takes a goal off. Answers with the way to put it back as it was, or null when it can't be taken off. */
export function takeOffGoal(classId: ClassId, student: StudentId, competency: CompetencyId): (() => void) | null {
  if (!isPlace(classId, student, competency)) return null;
  const change = layer().progress.setGoal(classId, { student, competency }, null);
  return () => void turnBack([change]);
}

/** The student's own words on a competency, as the teacher enters them, with how confident they are: 0 for not said. */
export function setReflection(
  classId: ClassId,
  student: StudentId,
  competency: CompetencyId,
  { words, confidence }: Pick<CompetencyGoal, 'words' | 'confidence'>,
): boolean {
  if (!isPlace(classId, student, competency)) return false;
  const said = { words: words.trim(), confidence: confidence || null };
  layer().progress.setSaid(classId, { student, competency }, said);
  return true;
}
