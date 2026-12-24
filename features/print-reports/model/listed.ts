// Which of a student's work the Assessments part lists, and in what order.
import type { ReportCard, ReportWork } from '../../../data-api/reportCard.ts';
import type { AssessmentChoices } from './choices.ts';

/** Before any is left off: a piece left off still takes one of the ten. Only Missing Work lists every missing piece, never
 * just ten (docs/DECISIONS.md, "Reporting polish" 2); today's page stops at ten. */
function inRange({ work }: ReportCard, choices: AssessmentChoices): readonly ReportWork[] {
  const listed = work.filter(
    piece =>
      (choices.range !== 'term' || piece.isThisTerm) &&
      (choices.notYetAssessed || piece.isAssessed) &&
      (!choices.onlyMissing || piece.status === 'missing'),
  );
  const kept = choices.range === 'last 10' && !choices.onlyMissing ? listed.slice(-10) : listed;
  return choices.order === 'newest' ? [...kept].reverse() : kept;
}

/** Only Missing Work lists every missing piece, left off or not. */
export const listedWork = (card: ReportCard, choices: AssessmentChoices): readonly ReportWork[] =>
  inRange(card, choices).filter(({ id }) => choices.onlyMissing || !choices.leftOff.includes(id));
