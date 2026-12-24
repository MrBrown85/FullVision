// The course grade's line, and the Categories part.
import type { CategoryId } from '../../../data-api/ids.ts';
import type { ReportCard } from '../../../data-api/reportCard.ts';
import type { AssessmentChoices } from './choices.ts';
import { LABELS } from './labels.ts';
import { listedWork } from './listed.ts';

export interface CourseGradeLine {
  readonly label: string;
  readonly grade: string;
}

export const courseGradeLine = ({ gradingStyle, courseGrade }: ReportCard): CourseGradeLine => ({
  label: gradingStyle === 'proficiency' ? 'Overall Proficiency' : 'Course Grade',
  grade: courseGrade || '—',
});

interface CategoryRow {
  readonly id: CategoryId;
  readonly name: string;
  /** "40%". '' in a Proficiency class, which prints none. */
  readonly weight: string;
  /** How many of its pieces the Assessments part lists. */
  readonly assessments: number;
  readonly grade: string;
}

export interface CategoryTable {
  /** Proficiency in a Proficiency class, else Grade. */
  readonly gradeTitle: string;
  readonly hasWeights: boolean;
  readonly rows: readonly CategoryRow[];
}

/** Null when no category has work. Its grade is for the year so far, whatever is listed; Only Missing Work changes no count. */
export function categoryTable(card: ReportCard, choices: AssessmentChoices): CategoryTable | null {
  if (!card.categories.length) return null;
  const hasWeights = card.gradingStyle !== 'proficiency';
  const listed = listedWork(card, { ...choices, onlyMissing: false });
  return {
    gradeTitle: hasWeights ? LABELS.grade : LABELS.proficiency,
    hasWeights,
    rows: card.categories.map(({ id, name, weight, grade }) => ({
      id,
      name,
      weight: hasWeights ? `${weight}%` : '',
      assessments: listed.filter(({ categoryId }) => categoryId === id).length,
      grade: grade || '—',
    })),
  };
}
