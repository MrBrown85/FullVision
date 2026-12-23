// The ways to score a new assessment, and a rubric as the list of them names it.
import type { ClassId } from '../../../data-api/ids.ts';
import type { NewScoring, Rubric } from '../../../data-api/newAssessment.ts';
import { readChoosable } from '../../../data-api/newAssessment.ts';

export interface ScoringWay {
  readonly id: NewScoring;
  readonly name: string;
}

const WITHOUT: readonly ScoringWay[] = [
  { id: 'rubric', name: 'Rubric' },
  { id: 'points', name: 'Points' },
  { id: 'complete', name: 'Complete/Incomplete' },
];
const WITH: readonly ScoringWay[] = [...WITHOUT, { id: 'competencies', name: 'Competencies' }];

/** In a class that has some, or while they are what it is scored by: the last of them may leave the class meanwhile. */
export const hasCompetencies = (classId: ClassId, scoring: NewScoring): boolean =>
  scoring === 'competencies' || readChoosable(classId).length > 0;

export const scoringWays = (classId: ClassId, scoring: NewScoring): readonly ScoringWay[] =>
  hasCompetencies(classId, scoring) ? WITH : WITHOUT;

export const rubricName = (rubric: Rubric): string =>
  `${rubric.name} (${rubric.criteria} ${rubric.criteria === 1 ? 'criterion' : 'criteria'})`;
