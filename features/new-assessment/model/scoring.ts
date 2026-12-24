// The ways to score a new assessment, and a rubric as the list of them names it.
import type { ClassId } from '../../../data-api/ids.ts';
import type { NewScoring } from '../../../data-api/assessmentFields.ts';
import { readChoosable } from '../../../data-api/choosable.ts';
import type { Rubric } from '../../../data-api/newAssessment.ts';
import { offersDibels } from '../../../data-api/newAssessment.ts';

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
const DIBELS: ScoringWay = { id: 'dibels', name: 'DIBELS 8 Benchmark' };

/** In a class that has some, or while they are what it is scored by: the last of them may leave the class meanwhile. */
export const hasCompetencies = (classId: ClassId, scoring: NewScoring): boolean =>
  scoring === 'competencies' || readChoosable(classId).length > 0;

export const scoringWays = (classId: ClassId, scoring: NewScoring): readonly ScoringWay[] => [
  ...(hasCompetencies(classId, scoring) ? WITH : WITHOUT),
  ...(scoring === 'dibels' || offersDibels(classId) ? [DIBELS] : []),
];

export const rubricName = (rubric: Rubric): string =>
  `${rubric.name} (${rubric.criteria} ${rubric.criteria === 1 ? 'criterion' : 'criteria'})`;
