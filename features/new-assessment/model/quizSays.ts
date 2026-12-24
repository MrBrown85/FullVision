// What the form tells the quiz on it.
import type { Choosable } from '../../../data-api/choosable.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { toCompetencyId } from '../../../data-api/ids.ts';
import type { QuizFormSays } from '../../../data-api/quizOnForm.ts';
import type { AssessmentDraft } from './draft.ts';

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
