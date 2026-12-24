// How the student sees their learning: their own confidence in each competency beside the teacher's level. A step apart is
// something to talk about.
import { kept } from '../../../data-api/changes.ts';
import type { CompetencyLevel } from '../../../data-api/competencyLevels.ts';
import { readCompetencyStandings } from '../../../data-api/competencyLevels.ts';
import { readGoals } from '../../../data-api/goals.ts';
import type { ClassId, CompetencyId, StudentId } from '../../../data-api/ids.ts';
import { stepName } from './goals.ts';
import { LABELS } from './labels.ts';

export interface SeesRow {
  readonly id: CompetencyId;
  readonly name: string;
  /** 1 to 4, 0 for not rated. */
  readonly step: number;
  readonly stepName: string;
  /** The teacher's level, 0 for none, and as the class shows it. */
  readonly level: number;
  readonly levelText: string;
  readonly note: string;
  /** They differ. */
  readonly isApart: boolean;
}

export interface SeesLearning {
  readonly rated: readonly SeesRow[];
  readonly unrated: readonly SeesRow[];
  /** The ones not rated fold away. */
  readonly isFolded: boolean;
}

/** More than this many not rated would hide what is. */
const MOST = 8;

function noteOf(step: number, level: number, name: string): string {
  if (!step) return `Ask ${name} to rate it in a reflection.`;
  if (!level) return LABELS.noLevelYet;
  if (step === level) return LABELS.youAgree;
  return step > level ? LABELS.ratesHigher : LABELS.ratesLower;
}

const nearest = ({ value, level }: CompetencyLevel) => (value > 0 ? Math.max(1, Math.min(4, level)) : 0);

/** `name`: "Ana". */
export const readSeesLearning = kept((classId: ClassId, studentId: StudentId, name: string): SeesLearning => {
  const steps = new Map(readGoals(classId, studentId).map(({ id, confidence }) => [id, confidence]));
  const rows = readCompetencyStandings(classId, studentId).competencies.map(one => {
    const [said, level] = [steps.get(one.id) ?? 0, nearest(one.now)];
    const step = said >= 1 && said <= 4 ? said : 0;
    return {
      id: one.id,
      name: one.name,
      step,
      stepName: stepName(step) || LABELS.notRatedYet,
      level,
      levelText: level ? one.now.text : LABELS.notYet,
      note: noteOf(step, level, name),
      isApart: step > 0 && level > 0 && step !== level,
    };
  });
  const rated = rows.filter(({ step }) => step);
  const unrated = rows.filter(({ step }) => !step);
  return { rated, unrated, isFolded: unrated.length > 0 && (rated.length > 0 || unrated.length > MOST) };
});
