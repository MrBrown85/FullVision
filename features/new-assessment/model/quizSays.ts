// What the form tells the quiz on it.
import type { Choosable } from '../../../data-api/choosable.ts';
import type { ClassId, CompetencyId } from '../../../data-api/ids.ts';
import { toCompetencyId } from '../../../data-api/ids.ts';
import type { AssessmentDraft } from './draft.ts';

/** The assessment as its form stands. */
interface QuizFormSays {
  readonly classId: ClassId;
  readonly scoring: 'competencies' | 'points' | 'complete' | 'other';
  readonly competencyIds: readonly CompetencyId[];
  readonly isAlone: boolean;
  readonly due: string;
}

export function quizSays(classId: ClassId, draft: AssessmentDraft, choosable: readonly Choosable[]): QuizFormSays {
  const { scoring, competencyIds, together, due, rubricId } = draft;
  const isScored = scoring === 'competencies' || scoring === 'points' || scoring === 'complete';
  // Rubric with none chosen is stored as levels on each competency.
  const isBare = scoring === 'rubric' && !rubricId;
  return {
    classId,
    scoring: isScored ? scoring : isBare ? 'competencies' : 'other',
    competencyIds: choosable
      .filter(({ id }) => competencyIds.includes(id))
      .map(({ storedAs }) => toCompetencyId(storedAs)),
    isAlone: together.way === 'individual',
    due,
  };
}
